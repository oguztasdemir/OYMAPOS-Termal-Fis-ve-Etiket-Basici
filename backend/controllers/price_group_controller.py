# -*- coding: utf-8 -*-
"""
📊 Price Group Controller (Stand & Fiyat Grupları Kontrol Merkezi)
Kara listede olsa bile aynı fiyatta olması gereken ürün gruplarını (Parti/Süper/Küçük Boy Cipsler,
Bebeto/Haribo/Kent/Yupo Jelibonlar, Meyveli Sodalar, Algida serileri vb.) tek tuşla kontrol eder
ve fiyat farklılıklarını tespit edip toplu güncelleme imkanı sunar.
"""
import re
import datetime
from collections import Counter
from typing import List
from fastapi import APIRouter
from pydantic import BaseModel

from backend.services.db.connection import db_session
from backend.services.db.history_repo import record_product_history
from backend.utils.text_utils import parse_price, clean_barcode_text
from backend.utils.response_utils import success_response, error_response

router = APIRouter(prefix="/api/price-groups", tags=["PriceGroups"])

class GroupBulkUpdateRequest(BaseModel):
    barcodes: List[str]
    new_price: float
    group_name: str = "Fiyat Grubu"

def _build_group_definitions():
    """Stand ve sabit fiyatlı ürün gruplarının kurallarını döner."""
    return [
        {
            "id": "cips_parti",
            "category": "Cipsler",
            "name": "🥔 Parti Boy Cipsler",
            "desc": "Lay's, Doritos, Ruffles, Çerezza, Patos, Cipso (Parti Boy / 155-195g)",
            "match": lambda t, b: (
                any(k in t for k in ("PARTİ BOY", "PARTI BOY", "155GR", "155 GR", "158GR", "160 GR", "195 GR", "DEV "))
                and any(c in f"{t} {b}" for c in ("LAYS", "DORİTOS", "DORITOS", "RUFFLES", "ÇEREZZA", "CEREZZA", "PATOS", "CİPSO", "CIPSO"))
                and "TUBE" not in t
            ),
        },
        {
            "id": "cips_super",
            "category": "Cipsler",
            "name": "🥔 Süper Boy Cipsler",
            "desc": "Lay's, Doritos, Ruffles, Çerezza, Patos, Cipso (Süper Boy / 103-135g)",
            "match": lambda t, b: (
                any(k in t for k in ("SÜPER BOY", "SUPER BOY", "104 GR", "105 GR", "103 GR", "103GR", "117GR", "121GR", "125 GR", "135 GR"))
                and any(c in f"{t} {b}" for c in ("LAYS", "DORİTOS", "DORITOS", "RUFFLES", "ÇEREZZA", "CEREZZA", "PATOS", "CİPSO", "CIPSO"))
                and "TUBE" not in t
            ),
        },
        {
            "id": "cips_kucuk",
            "category": "Cipsler",
            "name": "🥔 Küçük Boy Cipsler",
            "desc": "Lay's, Doritos, Ruffles, Cheetos, Patos (Küçük Boy / 35-50g)",
            "match": lambda t, b: (
                any(k in t for k in ("KÜÇÜK BOY", "KUCUK BOY", "50 GR", "50GR", "41GR", "35 GR"))
                and any(c in f"{t} {b}" for c in ("LAYS", "DORİTOS", "DORITOS", "RUFFLES", "CHEETOS", "PATOS"))
            ),
        },
        {
            "id": "cips_cheetos",
            "category": "Cipsler",
            "name": "🧀 Cheetos Cipsler",
            "desc": "Tüm Cheetos çeşitleri",
            "match": lambda t, b: "CHEETOS" in f"{t} {b}",
        },
        {
            "id": "cips_master_potato",
            "category": "Cipsler",
            "name": "🥫 Master Potato (Kutu)",
            "desc": "Tüm Master Potato kutu cipsler",
            "match": lambda t, b: "MASTER POTATO" in t,
        },
        {
            "id": "cips_tube",
            "category": "Cipsler",
            "name": "🥫 Cipso Tube & Chips Master",
            "desc": "Cipso Tube ve Chips Master rulo/tüp cipsler",
            "match": lambda t, b: "CİPSO TUBE" in t or "CIPSO TUBE" in t or "CHIPS MASTER" in t,
        },
        {
            "id": "cips_pringles",
            "category": "Cipsler",
            "name": "🥫 Pringles Cipsler",
            "desc": "Tüm Pringles kutu cipsler",
            "match": lambda t, b: "PRINGLES" in t or "PRİNGLES" in t,
        },
        {
            "id": "jelibon_bebeto",
            "category": "Jelibonlar",
            "name": "🐻 Bebeto Jelibonlar",
            "desc": "Tüm Bebeto jelibon ve yumuşak şekerler",
            "match": lambda t, b: "BEBETO" in f"{t} {b}",
        },
        {
            "id": "jelibon_haribo",
            "category": "Jelibonlar",
            "name": "🐻 Haribo Jelibonlar",
            "desc": "Tüm Haribo jelibon çeşitleri",
            "match": lambda t, b: "HARIBO" in f"{t} {b}" or "HARİBO" in f"{t} {b}",
        },
        {
            "id": "jelibon_kent",
            "category": "Jelibonlar",
            "name": "🐻 Kent Jelibonlar",
            "desc": "Tüm Kent Jelibon çeşitleri",
            "match": lambda t, b: "KENT" in f"{t} {b}" and ("JELİBON" in t or "JELIBON" in t),
        },
        {
            "id": "jelibon_yupo",
            "category": "Jelibonlar",
            "name": "🐻 Ülker Yupo Jelibonlar",
            "desc": "Tüm Ülker Yupo çeşitleri",
            "match": lambda t, b: "YUPO" in f"{t} {b}",
        },
        {
            "id": "soda_meyveli",
            "category": "İçecekler",
            "name": "🥤 Meyveli Sodalar (Tekli)",
            "desc": "Beypazarı, Avşar, Sırma, Kızılay, Uludağ, Kınık, Sarıkız (Tekli 200 ML)",
            "match": lambda t, b: (
                any(s in f"{t} {b}" for s in ("BEYPAZARI", "AVŞAR", "AVSAR", "SIRMA", "KIZILAY", "ULUDAĞ", "KINIK", "SARIKIZ"))
                and ("SODA" in t or any(f in t for f in ("LİMON", "ELMA", "ÇİLEK", "VİŞNE", "NAR", "KARADUT", "MANDALİNA", "KARPUZ", "MANGO")))
                and not re.search(r"6\s*'?L[Iİ]|6\*|6X|4 LT", t)
                and "SADE" not in t and "ELDE YIKAMA" not in t and "YAĞ" not in t and "GAZOZ" not in t and "LİMONATA" not in t
            ),
        },
        {
            "id": "soda_6li",
            "category": "İçecekler",
            "name": "🥤 6'lı Sodalar",
            "desc": "Tüm 6'lı maden suyu ve meyveli soda paketleri",
            "match": lambda t, b: (
                any(s in f"{t} {b}" for s in ("BEYPAZARI", "AVŞAR", "AVSAR", "SIRMA", "KIZILAY", "ULUDAĞ", "KINIK", "SARIKIZ"))
                and bool(re.search(r"6\s*'?L[Iİ]|6\*|6X", t))
            ),
        },
        {
            "id": "algida_cornetto",
            "category": "Dondurmalar",
            "name": "🍦 Algida Cornetto",
            "desc": "Tüm Algida Cornetto çeşitleri",
            "match": lambda t, b: "CORNETTO" in t or "CORNETTA" in t,
        },
        {
            "id": "algida_magnum",
            "category": "Dondurmalar",
            "name": "🍦 Algida Magnum",
            "desc": "Tüm Algida Magnum çeşitleri",
            "match": lambda t, b: "MAGNUM" in t,
        },
        {
            "id": "algida_cartedor",
            "category": "Dondurmalar",
            "name": "🍦 Algida Carte d'Or",
            "desc": "Tüm Algida Carte d'Or çeşitleri",
            "match": lambda t, b: "CARTE D" in t or "CARTEDOR" in t,
        },
    ]

@router.get("")
async def get_price_groups():
    """Tüm fiyat gruplarını, yaygın fiyatları ve fiyat sapmalarını (kara liste dahil) döner."""
    with db_session() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT barcode, title, brand, price, label_price, is_blacklisted, price_updated_at, updated_at
            FROM urunler
            WHERE COALESCE(is_archived, 0) = 0
            ORDER BY title ASC;
        """)
        all_rows = [dict(r) for r in cursor.fetchall()]

    group_defs = _build_group_definitions()
    result_groups = []

    for gdef in group_defs:
        matched_items = []
        for r in all_rows:
            t_up = (r.get("title") or "").upper()
            b_up = (r.get("brand") or "").upper()
            if gdef["match"](t_up, b_up):
                p_val = parse_price(r.get("price"))
                lp_val = parse_price(r.get("label_price")) if r.get("label_price") is not None else None
                matched_items.append({
                    "barcode": r["barcode"],
                    "title": r["title"],
                    "brand": r.get("brand") or "",
                    "price": round(p_val, 2),
                    "label_price": round(lp_val, 2) if lp_val is not None else None,
                    "is_blacklisted": bool(r.get("is_blacklisted")),
                    "price_updated_at": r.get("price_updated_at") or r.get("updated_at") or ""
                })

        prices = [x["price"] for x in matched_items if x["price"] > 0]
        mode_price = Counter(prices).most_common(1)[0][0] if prices else 0.0
        min_price = min(prices) if prices else 0.0
        max_price = max(prices) if prices else 0.0

        diff_count = 0
        for item in matched_items:
            diff = round(item["price"] - mode_price, 2)
            item["diff_from_mode"] = diff
            item["is_diff"] = abs(diff) > 0.001
            if item["is_diff"]:
                diff_count += 1

        # Farklı fiyatlı olanlar en üstte görünsün
        matched_items.sort(key=lambda x: (0 if x["is_diff"] else 1, x["price"], x["title"]))

        result_groups.append({
            "id": gdef["id"],
            "category": gdef["category"],
            "name": gdef["name"],
            "desc": gdef["desc"],
            "count": len(matched_items),
            "mode_price": mode_price,
            "min_price": min_price,
            "max_price": max_price,
            "diff_count": diff_count,
            "items": matched_items
        })

    return success_response(
        data={"groups": result_groups, "total_groups": len(result_groups)},
        message=f"{len(result_groups)} fiyat grubu analiz edildi."
    )

@router.post("/bulk-update")
async def bulk_update_group_prices(req: GroupBulkUpdateRequest):
    """Seçilen barkodların satış fiyatını tek hamlede günceller (etiket fiyatı korunur, geçmişe işlenir)."""
    if not req.barcodes:
        return error_response(message="Güncellenecek ürün seçilmedi.", status_code=400)
    if req.new_price <= 0:
        return error_response(message="Geçerli bir fiyat girilmelidir.", status_code=400)

    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    new_p = round(float(req.new_price), 2)
    updated_count = 0

    with db_session() as conn:
        cursor = conn.cursor()
        for raw_bc in req.barcodes:
            bc = clean_barcode_text(raw_bc)
            if not bc:
                continue
            row = cursor.execute("SELECT barcode, title, price, label_price FROM urunler WHERE barcode = ?;", (bc,)).fetchone()
            if not row:
                continue
            old_p = parse_price(row["price"])
            if abs(new_p - old_p) <= 0.001:
                continue
            old_label = parse_price(row["label_price"]) if row["label_price"] is not None else old_p
            diff_amt = round(new_p - old_p, 2)
            diff_pct = round((diff_amt / old_p * 100) if old_p > 0 else 0.0, 1)

            cursor.execute("""
                UPDATE urunler
                SET price = ?, price_num = ?,
                    label_price = COALESCE(label_price, ?),
                    price_updated_at = ?, updated_at = ?
                WHERE barcode = ?;
            """, (new_p, new_p, old_label, now_str, now_str, bc))

            record_product_history(
                conn,
                barcode=bc,
                event_type="price_change",
                old_title=row["title"],
                new_title=row["title"],
                old_price=old_p,
                new_price=new_p,
                diff_amount=diff_amt,
                diff_percent=diff_pct,
                source=f"Fiyat Grubu ({req.group_name})",
                device_name="Ana PC",
                details=f"{req.group_name} toplu fiyat eşitlemesi ({old_p:.2f} TL -> {new_p:.2f} TL)",
                sync_id=None,
                timestamp=now_str
            )
            updated_count += 1

    return success_response(
        data={"updated_count": updated_count, "new_price": new_p},
        message=f"{updated_count} ürünün satış fiyatı {new_p:.2f} TL olarak güncellendi."
    )
