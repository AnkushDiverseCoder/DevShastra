import requests


def get_json(url):
    for _ in range(5):
        res = requests.get(url)
        if res.status_code in (429, 503):
            continue
        res.raise_for_status()
        return res.json()
    raise RuntimeError(f"gave up on {url}")


url = "https://api.devshastra.test/readings"
total = 0
while url:
    page = get_json(url)
    total += sum(r["value"] for r in page["data"])
    url = page["next"]
print(total)
