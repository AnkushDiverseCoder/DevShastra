import requests

BASE = "https://api.devshastra.test"


def all_items(url):
    items = []
    while url:
        page = requests.get(url).json()
        items.extend(page["data"])
        url = page["next"]
    return items


best = None
for c in all_items(f"{BASE}/customers"):
    total = sum(o["amount_paise"] for o in all_items(f"{BASE}/customers/{c['id']}/orders"))
    if best is None or total > best[0] or (total == best[0] and c["id"] < best[1]):
        best = (total, c["id"], c["name"])
print(f"{best[2]} {best[0]}" if best else "none")
