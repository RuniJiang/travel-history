"""Optional offline refresh. The two compact, generated JSON files ship with the app.

python -m pip install opencc-python-reimplemented==0.1.7
python src/geo/rebuild.py /path/to/downloads

Supply these files in the downloads directory. Raw sources are not bundled.
cities.geojson  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places.geojson
airports.csv    https://davidmegginson.github.io/ourairports-data/airports.csv
ca.txt          https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_gaz_place_06.txt
"""

import csv
import json
import sys
from pathlib import Path

from opencc import OpenCC

source = Path(sys.argv[1])
out = Path(__file__).parent
simplified = OpenCC("t2s")
east_asia = {"CN", "HK", "MO", "TW", "JP", "KR"}
states = dict(zip(
    "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming".split("|"),
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(),
))
provinces = dict(zip(
    "Anhui|Beijing|Chongqing|Fujian|Gansu|Guangdong|Guangxi|Guizhou|Hainan|Hebei|Heilongjiang|Henan|Hubei|Hunan|Jiangsu|Jiangxi|Jilin|Liaoning|Nei Mongol|Ningxia Hui|Qinghai|Shaanxi|Shandong|Shanghai|Shanxi|Sichuan|Tianjin|Xinjiang Uygur|Xizang|Yunnan|Zhejiang".split("|"),
    "安徽 北京 重庆 福建 甘肃 广东 广西 贵州 海南 河北 黑龙江 河南 湖北 湖南 江苏 江西 吉林 辽宁 内蒙古 宁夏 青海 陕西 山东 上海 山西 四川 天津 新疆 西藏 云南 浙江".split(),
))
region_names = {
    "US": states, "CN": provinces,
    "CA": dict(zip(
        "Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Northwest Territories|Nova Scotia|Nunavut|Ontario|Prince Edward Island|Québec|Saskatchewan|Yukon".split("|"),
        "AB BC MB NB NL NT NS NU ON PE QC SK YT".split(),
    )),
}

# Use short, familiar display names while retaining the source name as a search alias.
names = {
    "华盛顿哥伦比亚特区": "华盛顿", "欧文": "尔湾", "奥克兰都会区": "奥克兰",
    "仁川广域": "仁川", "大田广域": "大田", "光州广域": "光州", "蔚山广域": "蔚山",
    "克赖斯特彻奇": "基督城", "沙加缅度": "萨克拉门托", "美因河畔法兰克福": "法兰克福",
    "圣马刁": "圣马特奥", "休斯敦": "休斯顿", "魁北克": "魁北克城",
}
# For these major hubs, use downtown coordinates instead of a metro-area center.
downtown = {
    ("US", "San Francisco"): (37.7749, -122.4194),
    ("US", "San Jose"): (37.3382, -121.8863),
    ("US", "Los Angeles"): (34.0522, -118.2437),
    ("US", "New York City"): (40.7128, -74.006),
    ("US", "San Diego"): (32.7157, -117.1611),
    ("US", "Seattle"): (47.6062, -122.3321),
    ("US", "Oakland"): (37.8044, -122.2712),
    ("US", "Chicago"): (41.8781, -87.6298),
    ("CA", "Vancouver"): (49.2827, -123.1207),
    ("CA", "Toronto"): (43.6532, -79.3832),
    ("CN", "Shanghai"): (31.2304, 121.4737),
    ("CN", "Beijing"): (39.9042, 116.4074),
    ("CN", "Shenzhen"): (22.5431, 114.0579),
    ("CN", "Guangzhou"): (23.1291, 113.2644),
    ("JP", "Tokyo"): (35.6762, 139.6503),
    ("JP", "Kyoto"): (35.0116, 135.7681),
    ("JP", "Osaka"): (34.6937, 135.5023),
    ("FR", "Paris"): (48.8566, 2.3522),
    ("GB", "London"): (51.5074, -0.1278),
    ("AU", "Sydney"): (-33.8688, 151.2093),
}


def dump(filename, rows):
    lines = [json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows]
    (out / filename).write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf8")
    print(filename, len(lines), "rows")


def cities():
    features = json.loads((source / "cities.geojson").read_text())["features"]
    # Prefer larger cities for ambiguous names. 苏州 before 宿州 for "Suzhou".
    places = sorted((f["properties"] for f in features),
                    key=lambda p: 3000000 if p["NAME_ZH"] == "苏州" else p["POP_MAX"],
                    reverse=True)
    california = set()
    for p in places:
        iso, area, en = p["ISO_A2"], p["ADM1NAME"], p["NAME_EN"]
        if iso == "-99":
            iso = {"Kosovo": "XK", "Northern Cyprus": "CY", "Somaliland": "SO"}[p["ADM0NAME"]]
        if not (p["POP_MAX"] >= 100000 or p["ADM0CAP"] or iso in east_asia or
                iso in {"CH", "IS", "NZ", "IT", "FR", "GB", "TH", "VN"} or
                area in {"California", "Hawaii", "Washington", "Oregon", "Nevada"}):
            continue
        if iso == "US" and area == "California":
            california.add(en)
        zh = simplified.convert(p["NAME_ZH"])
        label = names.get(zh, zh)
        if iso == "CN":
            # Reject ambiguous transliterations with mismatched Wikidata labels.
            if ((provinces.get(area), zh) in {("内蒙古", "婺源"), ("内蒙古", "吴川"), ("广西", "白城"),
                               ("陕西", "大理"), ("湖北", "荆门"), ("辽宁", "锦溪"),
                               ("甘肃", "安溪"), ("北京", "常平镇"), ("广西", "峄山镇"),
                               ("天津", "路南区"), ("黑龙江", "联合街道")}):
                continue
            if zh in {"西宁", "格尔木", "德令哈", "玉树", "结古街道", "贵德", "都兰"}:
                area = "Qinghai"
            if zh == "涿州":
                area = "Hebei"
            if zh == "临清":
                area = "Shandong"
        region = region_names.get(iso, {}).get(area, "")
        lat, lon = downtown.get((iso, en), (p["LATITUDE"], p["LONGITUDE"]))
        aliases = [zh]
        if iso in east_asia:
            aliases.append(p["NAME_ZHT"])
        if iso == "JP":
            aliases.append(p["NAME_JA"].removesuffix("市"))
        if iso == "KR":
            aliases.append(p["NAME_KO"])
        aliases = list(dict.fromkeys(a for a in aliases if a and a != label))
        yield [label, en, iso, round(lat, 4), round(lon, 4)] + ([region, *aliases] if region or aliases else [])

    # Additional Bay Area towns and other California cities missing from Natural Earth.
    with (source / "ca.txt").open() as file:
        for row in csv.DictReader(file, delimiter="|"):
            name, kind = row["NAME"].rsplit(" ", 1)
            if (kind in {"city", "town"} or name == "Stanford") and name not in california:
                yield [name, name, "US", round(float(row["INTPTLAT"]), 4),
                       round(float(row["INTPTLONG"]), 4), "CA"]


def airports():
    with (source / "airports.csv").open() as file:
        for p in csv.DictReader(file):
            code, iso = p["iata_code"], p["iso_country"]
            if not code or p["scheduled_service"] != "yes":
                continue
            if (p["type"] == "large_airport" or iso in east_asia or
                    p["iso_region"] in {"US-CA", "US-HI", "US-OR", "US-WA", "US-NV"} or
                    code in {"ASE", "JAC", "ZQN", "USM", "KBV", "REP", "SAI", "LPQ", "KEF", "JTR", "JMK"}):
                yield [code, p["name"], iso, round(float(p["latitude_deg"]), 5),
                       round(float(p["longitude_deg"]), 5)]


if __name__ == "__main__":
    dump("cities.json", cities())
    dump("airports.json", sorted(airports()))
