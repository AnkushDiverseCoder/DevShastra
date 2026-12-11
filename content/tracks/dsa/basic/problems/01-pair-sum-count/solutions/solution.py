import sys


def main():
    data = sys.stdin.buffer.read().split()
    n, k = int(data[0]), int(data[1])
    seen = {}
    pairs = 0
    for token in data[2:2 + n]:
        x = int(token)
        pairs += seen.get(k - x, 0)
        seen[x] = seen.get(x, 0) + 1
    print(pairs)


main()
