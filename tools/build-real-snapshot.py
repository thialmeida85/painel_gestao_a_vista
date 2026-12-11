#!/usr/bin/env python3
"""Gera o payload CommercialSnapshot a partir das fontes reais auditadas."""
from collections import defaultdict
from datetime import datetime, date
from pathlib import Path
import json, re
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "generated" / "commercial-snapshot.json"


def num(v):
    try:
        return float(v or 0)
    except (TypeError, ValueError):
        return 0.0


def channel(v):
    s = str(v or "").strip().upper()
    if s == "VAREJO": return "Varejo"
    if s == "ATACADO": return "Atacado"
    return None


def seller_type(name, ch):
    if ch == "Atacado" and re.search(r"\bATR\b", name.upper()):
        return "Representante"
    return "Interno"


def clean_name(name):
    return re.sub(r"^(VARE|VARC|VCORP|ATF|ATR|CMP)\s*-\s*", "", name, flags=re.I).strip()


def pct(value, base):
    return round((value / base) * 100, 2) if base else 0

# Fonte transacional: usar data/volume/valor de NF quando disponíveis.
ws = load_workbook(RAW / "Gestão da Produção.xlsx", read_only=True, data_only=True)["Gestao da ProdV6"]
rows = []
for r in ws.iter_rows(min_row=2, values_only=True):
    if not any(x is not None for x in r):
        continue
    ch = channel(r[5])
    d = r[50]
    seller = str(r[6] or "").strip()
    if not ch or not isinstance(d, datetime) or not seller:
        continue
    value = num(r[53])
    volume_kg = num(r[52])
    if value == 0 and volume_kg == 0:
        continue
    rows.append({
        "date": d.date(), "channel": ch, "seller": seller,
        "region": str(r[7] or r[8] or "Sem região").strip(),
        "city": str(r[10] or "").strip(), "value": value,
        "volume": volume_kg / 1000,
    })

if not rows:
    raise SystemExit("Nenhuma linha comercial com NF, peso e/ou valor foi encontrada.")

max_date = max(r["date"] for r in rows)
min_date = min(r["date"] for r in rows)
period = max_date.strftime("%Y-%m")

# Margens/meta do relatório mais recente auditado (27/11/2026), por vendedor.
margin_by_seller = {}
margin_ws = load_workbook(RAW / "MargemResumo_GABR_20261127_envio.xlsx", read_only=True, data_only=True)["Por vendedor"]
for r in margin_ws.iter_rows(min_row=6, values_only=True):
    seller = str(r[3] or "").strip()
    group = str(r[4] or "").strip().lower()
    if not seller or group != "total":
        continue
    actual_vol, target_vol = num(r[5]), num(r[6])
    revenue, margin1, margin2 = num(r[18]), num(r[20]), num(r[22])
    margin_by_seller[seller] = {
        "target": pct(actual_vol, target_vol),
        "margin1": pct(margin1, revenue),
        "margin2": pct(margin2, revenue),
    }

# Agregações de vendas reais.
by_channel = defaultdict(lambda: {"volume": 0, "value": 0, "count": 0})
by_seller = defaultdict(lambda: {"volume": 0, "value": 0, "count": 0, "region": "Sem região", "channel": None})
by_month = defaultdict(lambda: {"volume": 0, "value": 0, "count": 0})
by_region = defaultdict(lambda: {"volume": 0, "value": 0, "cities": set()})
for r in rows:
    c = by_channel[r["channel"]]
    c["volume"] += r["volume"]; c["value"] += r["value"]; c["count"] += 1
    key = (r["channel"], r["seller"])
    s = by_seller[key]
    s["channel"] = r["channel"]; s["volume"] += r["volume"]; s["value"] += r["value"]; s["count"] += 1
    if s["region"] == "Sem região" and r["region"]: s["region"] = r["region"]
    m = by_month[r["date"].strftime("%Y-%m")]
    m["volume"] += r["volume"]; m["value"] += r["value"]; m["count"] += 1
    rg = by_region[r["region"]]
    rg["volume"] += r["volume"]; rg["value"] += r["value"]
    if r["city"]: rg["cities"].add(r["city"])

summaries = []
for ch in ["Varejo", "Atacado"]:
    a = by_channel[ch]
    # Margens e metas só são preenchidas quando existem no relatório de margem.
    relevant = [margin_by_seller[k[1]] for k in by_seller if k[0] == ch and k[1] in margin_by_seller]
    w = sum(by_seller[k]["value"] for k in by_seller if k[0] == ch and k[1] in margin_by_seller) or 1
    summaries.append({
        "channel": ch, "volume": round(a["volume"], 2), "value": round(a["value"], 2),
        "margin1": round(sum(x["margin1"] * by_seller[k]["value"] for k,x in ((k,margin_by_seller[k[1]]) for k in by_seller if k[0] == ch and k[1] in margin_by_seller)) / w, 2) if relevant else 0,
        "margin2": round(sum(x["margin2"] * by_seller[k]["value"] for k,x in ((k,margin_by_seller[k[1]]) for k in by_seller if k[0] == ch and k[1] in margin_by_seller)) / w, 2) if relevant else 0,
        "previousYear": 0, "targetPercent": round(sum(x["target"] * by_seller[k]["value"] for k,x in ((k,margin_by_seller[k[1]]) for k in by_seller if k[0] == ch and k[1] in margin_by_seller)) / w, 2) if relevant else 0,
        "averagePrice": round(a["value"] / a["volume"], 2) if a["volume"] else 0,
        "ticket": round(a["value"] / a["count"], 2) if a["count"] else 0,
    })

sellers = []
for (ch, name), a in sorted(by_seller.items(), key=lambda item: item[1]["value"], reverse=True):
    meta = margin_by_seller.get(name, {})
    sellers.append({
        "name": clean_name(name), "region": a["region"], "channel": ch,
        "sellerType": seller_type(name, ch), "volume": round(a["volume"], 2),
        "value": round(a["value"], 2), "averagePrice": round(a["value"] / a["volume"], 2) if a["volume"] else 0,
        "targetPercent": meta.get("target", 0),
    })

monthly = []
for i in range(11, -1, -1):
    # Retém somente meses efetivamente presentes na carga; o painel não fabrica meses.
    y, m = max_date.year, max_date.month - i
    while m <= 0: y -= 1; m += 12
    key = f"{y:04d}-{m:02d}"
    a = by_month.get(key)
    if a:
        monthly.append({"month": key, "value": round(a["value"], 2), "previousYear": 0, "margin1": 0, "margin2": 0, "averagePrice": round(a["value"] / a["volume"], 2) if a["volume"] else 0, "ticket": round(a["value"] / a["count"], 2) if a["count"] else 0})

snapshot = {
    "updatedAt": datetime.now().astimezone().isoformat(),
    "period": f"{min_date.strftime('%m/%Y')} a {max_date.strftime('%m/%Y')} · NF até {max_date.strftime('%d/%m/%Y')}",
    "summaries": summaries, "sellers": sellers, "monthly": monthly,
    # Sem população/consumo per capita na carga validada, não publicar share inventado.
    "regions": [],
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(json.dumps({"output": str(OUT), "rows": len(rows), "dateMin": str(min_date), "dateMax": str(max_date), "sellers": len(sellers), "monthly": len(monthly), "summaries": summaries}, ensure_ascii=False, indent=2))
