#include <algorithm>
#include <iostream>
#include <string>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    cin >> n >> q;
    vector<long long> a(n);
    for (auto& x : a) cin >> x;
    string out;
    for (int j = 0; j < q; j++) {
        long long x;
        cin >> x;
        auto it = lower_bound(a.begin(), a.end(), x);
        out += (it == a.end() ? string("-1") : to_string(it - a.begin() + 1));
        out += '\n';
    }
    cout << out;
    return 0;
}
