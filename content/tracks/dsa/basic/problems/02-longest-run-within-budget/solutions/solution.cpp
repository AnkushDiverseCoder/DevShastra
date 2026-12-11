#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long budget;
    cin >> n >> budget;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;
    long long sum = 0; // can exceed 2^31 - 1
    int best = 0, left = 0;
    for (int right = 0; right < n; right++) {
        sum += a[right];
        while (sum > budget) sum -= a[left++];
        best = max(best, right - left + 1);
    }
    cout << best << "\n";
    return 0;
}
