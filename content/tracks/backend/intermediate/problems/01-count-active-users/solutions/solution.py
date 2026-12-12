import requests

url = "https://api.devshastra.test/users?status=active"
count = 0
while url:
    page = requests.get(url).json()
    count += len(page["data"])
    url = page["next"]
print(count)
