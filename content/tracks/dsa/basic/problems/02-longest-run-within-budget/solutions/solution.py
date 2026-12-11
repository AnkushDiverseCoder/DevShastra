import sys


def main():
    data = sys.stdin.buffer.read().split()
    n, budget = int(data[0]), int(data[1])
    a = list(map(int, data[2:2 + n]))
    total = 0
    best = 0
    left = 0
    for right, x in enumerate(a):
        total += x
        while total > budget:
            total -= a[left]
            left += 1
        best = max(best, right - left + 1)
    print(best)


main()
