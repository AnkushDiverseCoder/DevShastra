import requests

BASE = "https://api.devshastra.test"
names = {}


def owner(user_id):
    if user_id is None:
        return "unassigned"
    if user_id not in names:
        res = requests.get(f"{BASE}/users/{user_id}")
        names[user_id] = "former member" if res.status_code == 404 else res.json()["name"]
    return names[user_id]


url = f"{BASE}/tasks"
while url:
    page = requests.get(url).json()
    for t in page["data"]:
        print(f"{t['title']}: {owner(t['owner_id'])}")
    url = page["next"]
