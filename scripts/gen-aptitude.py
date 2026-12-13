"""Generates original aptitude items with computed answers and worked solutions.

Run from the repo root (it rewrites content/tracks/aptitude/*/practice and content/mocks/01-bank-po-prelims-1.yaml):
    python3 scripts/gen-aptitude.py content scripts/gen-aptitude-english-refs.txt
The seed is fixed, so the output is the same each run. Items stay needs-human-review until a person checks them.

Every answer is computed here; puzzles, syllogisms and inequalities are checked by brute force.
Writes YAML with every scalar JSON-quoted (valid YAML, no ': ' surprises).
"""
import itertools
import json
import math
import random
import sys
from fractions import Fraction

CM = "https://openstax.org/books/contemporary-mathematics/pages/"
IA = "https://openstax.org/books/intermediate-algebra-2e/pages/"
PA = "https://openstax.org/books/prealgebra-2e/pages/"
DOCS = {
    "percentage": CM + "6-1-understanding-percent",
    "profit-loss": CM + "6-2-discounts-markups-and-sales-tax",
    "simple-interest": CM + "6-3-simple-interest",
    "compound-interest": CM + "6-4-compound-interest",
    "ratio": IA + "7-5-solve-applications-with-rational-equations",
    "time-work": IA + "7-5-solve-applications-with-rational-equations",
    "speed-distance": IA + "7-5-solve-applications-with-rational-equations",
    "average": CM + "8-3-mean-median-and-mode",
    "ages": PA + "9-1-use-a-problem-solving-strategy",
    "number-series": IA + "12-2-arithmetic-sequences",
    "simplification": IA + "1-3-fractions",
    "quadratic": IA + "9-3-solve-quadratic-equations-using-the-quadratic-formula",
    "data-interpretation": CM + "8-2-visualizing-data",
    "syllogism": CM + "2-1-statements-and-quantifiers",
    "inequality": CM + "2-7-logical-arguments",
    "coding-decoding": PA + "9-1-use-a-problem-solving-strategy",
    "blood-relations": PA + "9-1-use-a-problem-solving-strategy",
    "direction": PA + "9-3-use-properties-of-angles-triangles-and-the-pythagorean-theorem",
    "ranking": PA + "9-1-use-a-problem-solving-strategy",
    "seating": PA + "9-1-use-a-problem-solving-strategy",
    "letter-series": PA + "9-1-use-a-problem-solving-strategy",
}

R = random.Random(20261213)
NAMES = ["Asha", "Ravi", "Meena", "Kabir", "Isha", "Farhan", "Neha", "Tara", "Vikram", "Lata", "Rohan", "Sana", "Dev", "Pooja", "Arjun", "Zoya"]


def fmt(x):
    """Numbers as people write them: no trailing .0, at most 2 decimals."""
    if isinstance(x, Fraction):
        x = float(x)
    if abs(x - round(x)) < 1e-9:
        return f"{int(round(x)):,}".replace(",", ",")
    return f"{x:,.2f}".rstrip("0").rstrip(".")


def rupees(x):
    return "₹" + fmt(x)


def options_for(correct, wrong, n):
    """correct + distinct wrong options, shuffled; returns (options, answer index)."""
    seen = [correct]
    for w in wrong:
        if w not in seen:
            seen.append(w)
        if len(seen) == n:
            break
    if len(seen) < n:
        raise ValueError(f"not enough distractors for {correct}: {wrong}")
    opts = seen[:]
    R.shuffle(opts)
    return opts, opts.index(correct)


def numeric(correct, n, deltas, show=fmt):
    """Options from a numeric answer and nearby wrong values (computed from common slips)."""
    wrong = [d for d in deltas if d != correct and d > 0]
    R.shuffle(wrong)
    step = max(1, round(abs(float(correct)) * 0.05)) if float(correct) >= 1 else Fraction(1, 10)
    extra = [correct + step * k for k in (1, -1, 2, -2, 3, -3, 4)]
    wrong += [x for x in extra if x > 0]
    opts, ans = options_for(show(correct), [show(w) for w in wrong], n)
    return opts, ans


def item(id_, topic, prompt, opts, ans, explanation, code=None):
    it = {"id": id_, "type": "mcq", "prompt": prompt}
    if code:
        it["code"] = code
        it["codeLang"] = "text"
    it.update({"options": opts, "answer": ans, "explanation": explanation, "docs": DOCS[topic], "review": "needs-human-review", "topic": topic})
    return it


# ---------------------------------------------------------------- Quant

def q_percent_of(i, n):
    p = R.choice([12, 15, 18, 24, 35, 45, 62.5, 37.5, 16])
    base = R.choice([240, 320, 480, 560, 640, 720, 880, 960])
    ans = Fraction(str(p)) * base / 100
    deltas = [ans + 4, ans - 4, ans * Fraction(11, 10), ans + base / 100, ans - base / 100 * 2]
    opts, a = numeric(ans, n, deltas)
    return item(i, "percentage", f"What is {fmt(p)}% of {base}?", opts, a,
                f"{fmt(p)}% of {base} = {fmt(p)} ÷ 100 × {base} = **{fmt(ans)}**.")


def q_percent_change(i, n):
    old = R.choice([400, 500, 640, 800, 1200, 1600, 2500])
    pct = R.choice([5, 12.5, 15, 20, 25, 30, 37.5, 40])
    up = R.random() < 0.6
    new = old * (1 + pct / 100) if up else old * (1 - pct / 100)
    word = "rises" if up else "falls"
    wrong_base = abs(new - old) / new * 100
    deltas = [pct + 5, pct - 2.5, round(wrong_base, 2), pct * 2]
    opts, a = numeric(pct, n, deltas, lambda v: fmt(v) + "%")
    return item(i, "percentage", f"The monthly fee for a course {word} from {rupees(old)} to {rupees(new)}. By what percent did it {'rise' if up else 'fall'}?", opts, a,
                f"Change = {rupees(abs(new - old))}. Percent change is measured on the **old** value: {fmt(abs(new - old))} ÷ {fmt(old)} × 100 = **{fmt(pct)}%**. "
                f"Dividing by the new value ({fmt(round(wrong_base, 2))}%) is the usual slip.")


def q_successive(i, n):
    a_, b_ = R.choice([(20, 10), (25, 20), (10, 10), (30, 20), (40, 25), (20, 25)])
    net = (1 + a_ / 100) * (1 - b_ / 100) * 100 - 100
    deltas = [a_ - b_, abs(net) + 2, abs(net) + 1, a_ + b_, abs(abs(net) - 1)]
    sign = "increase" if net > 0 else "decrease" if net < 0 else "no change"
    if net == 0:
        return q_percent_change(i, n)
    opts, ans = options_for(f"{fmt(abs(net))}% {sign}",
                            [f"{fmt(d)}% {sign}" for d in deltas if d > 0 and abs(d - abs(net)) > 1e-9] + [f"{fmt(abs(net))}% {'decrease' if net > 0 else 'increase'}"], n)
    return item(i, "percentage", f"A share price rises by {a_}% and then falls by {b_}%. What is the net change?", opts, ans,
                f"Use multipliers: 1.{a_:02d} × {fmt(1 - b_ / 100)} = {fmt((1 + a_ / 100) * (1 - b_ / 100))}. "
                f"So the price ends at {fmt((1 + a_ / 100) * (1 - b_ / 100) * 100)}% of where it started: a net **{fmt(abs(net))}% {sign}**. "
                f"Subtracting the percents ({a_} − {b_}) ignores that the second change acts on a new base.")


def q_ratio_share(i, n):
    parts = R.choice([(2, 3, 5), (3, 4, 5), (1, 2, 3), (4, 5, 6), (2, 5, 7)])
    k = R.choice([120, 150, 180, 240, 300, 360])
    total = sum(parts) * k
    who = R.randrange(3)
    names = R.sample(NAMES, 3)
    ans = parts[who] * k
    deltas = [p * k for p in parts if p != parts[who]] + [ans + k, ans - k]
    opts, a = numeric(ans, n, deltas, rupees)
    return item(i, "ratio", f"{rupees(total)} is shared among {names[0]}, {names[1]} and {names[2]} in the ratio {parts[0]} : {parts[1]} : {parts[2]}. How much does {names[who]} get?", opts, a,
                f"Total parts = {parts[0]} + {parts[1]} + {parts[2]} = {sum(parts)}. One part = {fmt(total)} ÷ {sum(parts)} = {fmt(k)}. "
                f"{names[who]} gets {parts[who]} parts = **{rupees(ans)}**.")


def q_ratio_chain(i, n):
    a, b1 = R.choice([(2, 3), (3, 4), (4, 5), (5, 6), (3, 5)])
    b2, c = R.choice([(4, 5), (2, 3), (6, 7), (3, 2), (5, 4)])
    A, C = a * b2, b1 * c
    g = math.gcd(A, C)
    right = f"{A // g} : {C // g}"
    wrong = [f"{a} : {c}", f"{c} : {a}", f"{C // g} : {A // g}", f"{a * c} : {b1 * b2}", f"{A // g + 1} : {C // g}"]
    opts, ans = options_for(right, [w for w in wrong if w != right], n)
    return item(i, "ratio", f"If A : B = {a} : {b1} and B : C = {b2} : {c}, what is A : C?", opts, ans,
                f"Make B the same in both: A : B = {a * b2} : {b1 * b2} and B : C = {b1 * b2} : {b1 * c}. "
                f"So A : C = {A} : {C} = **{right}**.")


def q_profit(i, n):
    cp = R.choice([400, 500, 800, 1200, 1500, 2000, 2400])
    mark = R.choice([20, 25, 40, 50])
    disc = R.choice([10, 12.5, 20, 25])
    mp = cp * (1 + mark / 100)
    sp = mp * (1 - disc / 100)
    pct = (sp - cp) / cp * 100
    if abs(pct) < 1e-9:
        return q_profit(i, n)
    word = "profit" if pct > 0 else "loss"
    deltas = [mark - disc, abs(pct) + 2, abs(pct) + 5, abs(pct * 2), abs(abs(pct) - 2.5)]
    opts, ans = options_for(f"{fmt(abs(pct))}% {word}", [f"{fmt(d)}% {word}" for d in deltas if d > 0 and abs(d - abs(pct)) > 1e-9], n)
    return item(i, "profit-loss", f"A shopkeeper buys a lamp for {rupees(cp)}, marks it {mark}% above cost, then gives a {fmt(disc)}% discount on the marked price. What is the profit or loss percent?", opts, ans,
                f"Marked price = {fmt(cp)} × {fmt(1 + mark / 100)} = {rupees(mp)}. Selling price = {fmt(mp)} × {fmt(1 - disc / 100)} = {rupees(sp)}. "
                f"{word.capitalize()} = {rupees(abs(sp - cp))} on a cost of {rupees(cp)}: {fmt(abs(sp - cp))} ÷ {fmt(cp)} × 100 = **{fmt(abs(pct))}% {word}**. "
                f"The discount is on the marked price, so {mark}% − {fmt(disc)}% is wrong.")


def q_profit_sp(i, n):
    cp = R.choice([250, 360, 450, 640, 720, 840, 960])
    pct = R.choice([10, 15, 20, 25, 12.5])
    sp = cp * (1 + pct / 100)
    deltas = [cp * (1 - pct / 100), sp + 10, sp - cp * pct / 200, cp + pct]
    opts, a = numeric(sp, n, deltas, rupees)
    return item(i, "profit-loss", f"An item costs {rupees(cp)}. At what price must it be sold to make a {fmt(pct)}% profit?", opts, a,
                f"Profit = {fmt(pct)}% of {fmt(cp)} = {rupees(cp * pct / 100)}. Selling price = {fmt(cp)} + {fmt(cp * pct / 100)} = **{rupees(sp)}**.")


def q_si(i, n):
    p = R.choice([5000, 8000, 12000, 15000, 20000, 25000])
    r = R.choice([4, 5, 6, 7.5, 8, 10, 12])
    t = R.choice([2, 3, 4, 5])
    si = p * r * t / 100
    deltas = [p * ((1 + r / 100) ** t - 1), si + p * r / 100, si - p * r / 100, p * r / 100]
    opts, a = numeric(si, n, [round(d, 2) for d in deltas], rupees)
    return item(i, "simple-interest", f"What is the simple interest on {rupees(p)} at {fmt(r)}% a year for {t} years?", opts, a,
                f"Simple interest = P × R × T ÷ 100 = {fmt(p)} × {fmt(r)} × {t} ÷ 100 = **{rupees(si)}**.")


def q_si_rate(i, n):
    p = R.choice([4000, 6000, 8000, 10000, 12500])
    r = R.choice([4, 5, 6, 8, 10])
    t = R.choice([2, 3, 4, 5])
    amount = p + p * r * t / 100
    deltas = [r + 1, r - 1, r * 2, r + 2]
    opts, a = numeric(r, n, deltas, lambda v: fmt(v) + "%")
    return item(i, "simple-interest", f"A sum of {rupees(p)} grows to {rupees(amount)} in {t} years at simple interest. What is the yearly rate?", opts, a,
                f"Interest = {fmt(amount)} − {fmt(p)} = {rupees(amount - p)}. Rate = interest × 100 ÷ (P × T) = {fmt(amount - p)} × 100 ÷ ({fmt(p)} × {t}) = **{fmt(r)}%**.")


def q_ci(i, n):
    p = R.choice([5000, 8000, 10000, 12000, 20000])
    r = R.choice([5, 10, 20, 15])
    ci = p * (1 + r / 100) ** 2 - p
    si = p * r * 2 / 100
    deltas = [si, ci + p * r / 100, ci - (ci - si) * 2, ci + 50]
    opts, a = numeric(round(ci, 2), n, [round(d, 2) for d in deltas], rupees)
    return item(i, "compound-interest", f"What is the compound interest on {rupees(p)} for 2 years at {r}% a year, compounded yearly?", opts, a,
                f"Amount = {fmt(p)} × (1 + {r}/100)² = {fmt(p)} × {fmt((1 + r / 100) ** 2)} = {rupees(p * (1 + r / 100) ** 2)}. "
                f"Interest = amount − principal = **{rupees(ci)}**. (Simple interest would be {rupees(si)}; the extra {rupees(ci - si)} is interest on the first year's interest.)")


def q_average(i, n):
    k = R.choice([5, 6, 8, 10])
    avg = R.choice([24, 32, 45, 48, 56, 60])
    new = R.choice([avg + k + 1, avg + 2 * (k + 1), avg - (k + 1), avg + 3 * (k + 1)])
    new_avg = Fraction(k * avg + new, k + 1)
    if new_avg.denominator != 1:
        return q_average(i, n)
    deltas = [Fraction(avg + new, 2), new_avg + 1, new_avg - 1, Fraction(k * avg + new, k)]
    opts, a = numeric(new_avg, n, deltas)
    return item(i, "average", f"The average of {k} numbers is {avg}. When one more number, {new}, is added, what is the new average?", opts, a,
                f"Sum of the {k} numbers = {k} × {avg} = {k * avg}. New sum = {k * avg} + {new} = {k * avg + new}, over {k + 1} numbers: "
                f"{k * avg + new} ÷ {k + 1} = **{fmt(new_avg)}**.")


def q_average_missing(i, n):
    nums = sorted(R.sample(range(20, 90), 4))
    target = R.choice([50, 55, 60, 45, 52])
    missing = target * 5 - sum(nums)
    if missing <= 0 or missing in nums:
        return q_average_missing(i, n)
    deltas = [missing + 5, missing - 5, target, missing + 10]
    opts, a = numeric(missing, n, deltas)
    return item(i, "average", f"The average of five test scores is {target}. Four of them are {nums[0]}, {nums[1]}, {nums[2]} and {nums[3]}. What is the fifth?", opts, a,
                f"Total of five = 5 × {target} = {5 * target}. The four add to {sum(nums)}. Fifth = {5 * target} − {sum(nums)} = **{missing}**.")


def q_ages(i, n):
    son = R.randint(6, 15)
    k = R.choice([3, 4])
    later = R.choice([4, 5, 6, 8, 10])
    father = k * son
    m_num = father + later
    m_den = son + later
    g = math.gcd(m_num, m_den)
    if m_den // g == 1:
        return q_ages(i, n)
    a, b = R.sample(NAMES, 2)
    deltas = [son + later, son - 2, son + 2, father // 2]
    opts, ans = numeric(son, n, deltas)
    return item(i, "ages", f"{a}'s father is {k} times as old as {a}. In {later} years, the ratio of their ages will be {m_num // g} : {m_den // g}. How old is {a} now?", opts, ans,
                f"Let {a} be x, so the father is {k}x. In {later} years: ({k}x + {later}) : (x + {later}) = {m_num // g} : {m_den // g}. "
                f"Cross-multiply: {m_den // g}({k}x + {later}) = {m_num // g}(x + {later}), so x = **{son}**. Check: {father + later} : {son + later} = {m_num // g} : {m_den // g}.")


def q_work(i, n):
    pairs = [(10, 15), (12, 24), (20, 30), (6, 12), (15, 30), (10, 40), (18, 36), (12, 36)]
    a_, b_ = R.choice(pairs)
    tog = Fraction(a_ * b_, a_ + b_)
    deltas = [Fraction(a_ + b_, 2), tog + 2, tog - 1, Fraction(abs(b_ - a_))]
    opts, ans = numeric(tog, n, deltas, lambda v: fmt(v) + " days")
    x, y = R.sample(NAMES, 2)
    return item(i, "time-work", f"{x} can finish a job in {a_} days and {y} in {b_} days. How long will they take working together?", opts, ans,
                f"Per day, {x} does 1/{a_} and {y} does 1/{b_} of the job. Together: 1/{a_} + 1/{b_} = {Fraction(1, a_) + Fraction(1, b_)} of the job a day. "
                f"Time = 1 ÷ {Fraction(1, a_) + Fraction(1, b_)} = **{fmt(tog)} days**. Averaging the days ({fmt(Fraction(a_ + b_, 2))}) is the classic slip.")


def q_pipes(i, n):
    fill, empty = R.choice([(6, 9), (8, 12), (10, 15), (12, 20), (4, 6), (5, 20), (9, 18)])
    net = Fraction(fill * empty, empty - fill)
    deltas = [Fraction(fill * empty, fill + empty), net + 3, Fraction(empty - fill), net - 2]
    opts, ans = numeric(net, n, deltas, lambda v: fmt(v) + " hours")
    return item(i, "time-work", f"A pipe fills a tank in {fill} hours. A leak empties the full tank in {empty} hours. With both working, how long does the empty tank take to fill?", opts, ans,
                f"Each hour: +1/{fill} − 1/{empty} = {Fraction(1, fill) - Fraction(1, empty)} of the tank. Time = 1 ÷ {Fraction(1, fill) - Fraction(1, empty)} = **{fmt(net)} hours**.")


def q_train(i, n):
    v = R.choice([36, 54, 72, 90, 108])
    ms = v * 5 / 18
    t = R.choice([10, 12, 15, 18, 20])
    length = ms * t
    plat = R.choice([0, 0, 100, 150, 200])
    if plat:
        time = (length + plat) / ms
        prompt = f"A train {fmt(length)} m long runs at {v} km/h. How many seconds does it take to cross a platform {plat} m long?"
        expl = (f"{v} km/h = {v} × 5/18 = {fmt(ms)} m/s. To clear the platform the train covers its own length plus the platform: {fmt(length)} + {plat} = {fmt(length + plat)} m. "
                f"Time = {fmt(length + plat)} ÷ {fmt(ms)} = **{fmt(time)} s**.")
        deltas = [length / ms, plat / ms, time + 4, (length + plat) / v]
    else:
        time = t
        prompt = f"A train {fmt(length)} m long runs at {v} km/h. How many seconds does it take to pass a signal pole?"
        expl = f"{v} km/h = {v} × 5/18 = {fmt(ms)} m/s. Passing a pole means covering its own length: {fmt(length)} ÷ {fmt(ms)} = **{fmt(time)} s**."
        deltas = [time + 3, time * 2, length / v, time - 2]
    opts, ans = numeric(time, n, [round(d, 2) for d in deltas], lambda x: fmt(x) + " s")
    return item(i, "speed-distance", prompt, opts, ans, expl)


def q_avg_speed(i, n):
    a_, b_ = R.choice([(40, 60), (30, 60), (60, 90), (36, 45), (48, 72), (20, 30)])
    avg = Fraction(2 * a_ * b_, a_ + b_)
    deltas = [Fraction(a_ + b_, 2), avg + 2, avg - 3, Fraction(b_ - a_)]
    opts, ans = numeric(avg, n, deltas, lambda x: fmt(x) + " km/h")
    return item(i, "speed-distance", f"A bus goes from one town to another at {a_} km/h and comes back on the same road at {b_} km/h. What is its average speed for the round trip?", opts, ans,
                f"Average speed = total distance ÷ total time. For equal distances d: 2d ÷ (d/{a_} + d/{b_}) = 2 × {a_} × {b_} ÷ ({a_} + {b_}) = **{fmt(avg)} km/h**. "
                f"It is not ({a_} + {b_}) ÷ 2, because the bus spends longer at the slower speed.")


def q_relative(i, n):
    a_, b_ = R.choice([(40, 50), (36, 54), (45, 63), (30, 42)])
    gap = R.choice([18, 27, 36, 45])
    meet = Fraction(gap, a_ + b_) * 60
    if meet.denominator != 1:
        return q_relative(i, n)
    deltas = [Fraction(gap, b_ - a_) * 60, meet + 6, meet * 2, meet - 3]
    opts, ans = numeric(meet, n, deltas, lambda x: fmt(x) + " minutes")
    return item(i, "speed-distance", f"Two cyclists start at the same time from towns {gap} km apart and ride towards each other at {a_} km/h and {b_} km/h. After how many minutes do they meet?", opts, ans,
                f"Moving towards each other, the gap closes at {a_} + {b_} = {a_ + b_} km/h. Time = {gap} ÷ {a_ + b_} h = {fmt(Fraction(gap, a_ + b_))} h = **{fmt(meet)} minutes**.")


def q_series(i, n):
    kind = R.choice(["ap", "gp", "diff2", "mul_add", "squares"])
    if kind == "ap":
        a, d = R.randint(3, 30), R.choice([4, 6, 7, 9, 11, 13])
        seq = [a + k * d for k in range(6)]
        expl = f"Each term adds {d}: {', '.join(map(str, seq[:5]))}, so the next is {seq[4]} + {d} = **{seq[5]}**."
    elif kind == "gp":
        a, r = R.randint(2, 7), R.choice([2, 3])
        seq = [a * r ** k for k in range(6)]
        expl = f"Each term is multiplied by {r}. Next: {seq[4]} × {r} = **{seq[5]}**."
    elif kind == "diff2":
        a, d, s = R.randint(5, 40), R.randint(2, 6), R.choice([2, 3, 4])
        seq = [a]
        for k in range(5):
            seq.append(seq[-1] + d + k * s)
        diffs = [seq[k + 1] - seq[k] for k in range(5)]
        expl = f"The differences are {', '.join(map(str, diffs[:4]))}: they grow by {s}. The next difference is {diffs[4]}, so {seq[4]} + {diffs[4]} = **{seq[5]}**."
    elif kind == "mul_add":
        a, m, c = R.randint(2, 9), 2, R.choice([1, 2, 3, -1])
        seq = [a]
        for _ in range(5):
            seq.append(seq[-1] * m + c)
        sign = f"+ {c}" if c > 0 else f"− {-c}"
        expl = f"Each term is (previous × {m}) {sign}. Next: {seq[4]} × {m} {sign} = **{seq[5]}**."
    else:
        a = R.randint(3, 9)
        c = R.choice([1, -1, 2])
        seq = [(a + k) ** 2 + c for k in range(6)]
        sign = f"+ {c}" if c > 0 else f"− {-c}"
        expl = f"The terms are squares {sign}: {', '.join(f'{(a + k)}² {sign}' for k in range(3))}… Next: {a + 5}² {sign} = **{seq[5]}**."
    ans = seq[5]
    deltas = [ans + 2, ans - 2, ans + (seq[5] - seq[4]), ans + 1, ans - 4]
    opts, a_ = numeric(ans, n, deltas)
    return item(i, "number-series", f"What comes next? {', '.join(map(str, seq[:5]))}, ?", opts, a_, expl)


def q_simplify(i, n):
    p = R.choice([25, 40, 75, 12.5, 60])
    b = R.choice([480, 640, 720, 880, 960])
    c = R.randint(11, 19)
    d = R.choice([48, 63, 84, 96, 108])
    e = R.choice([4, 6, 12, 3, 7])
    if d % e:
        return q_simplify(i, n)
    ans = p * b / 100 + c * c - d // e
    deltas = [ans + 10, ans - 10, p * b / 100 + c * 2 - d // e, ans + d // e * 2, ans + 1]
    opts, a = numeric(ans, n, deltas)
    return item(i, "simplification", f"Simplify: {fmt(p)}% of {b} + {c}² − {d} ÷ {e}", opts, a,
                f"Division and powers first. {fmt(p)}% of {b} = {fmt(p * b / 100)}; {c}² = {c * c}; {d} ÷ {e} = {d // e}. "
                f"Then {fmt(p * b / 100)} + {c * c} − {d // e} = **{fmt(ans)}**.")


def q_fraction(i, n):
    a, b = R.choice([(3, 4), (2, 5), (5, 8), (7, 12), (4, 9)])
    c, d = R.choice([(1, 6), (3, 10), (5, 6), (2, 3)])
    total = R.choice([1440, 2160, 2880, 3600])
    v = Fraction(a, b) * Fraction(c, d) * total
    if v.denominator != 1:
        return q_fraction(i, n)
    deltas = [Fraction(a, b) * total, Fraction(c, d) * total, v * 2, v + 12]
    opts, ans = numeric(v, n, deltas)
    return item(i, "simplification", f"Find {c}/{d} of {a}/{b} of {total}.", opts, ans,
                f"{a}/{b} of {total} = {fmt(Fraction(a, b) * total)}. {c}/{d} of that = {fmt(Fraction(a, b) * total)} × {c} ÷ {d} = **{fmt(v)}**.")


QUAD_OPTS = ["x > y", "x < y", "x ≥ y", "x ≤ y", "x = y or the relation cannot be found"]


def quad_relation(xs, ys):
    if all(x > y for x in xs for y in ys):
        return "x > y"
    if all(x < y for x in xs for y in ys):
        return "x < y"
    if all(x >= y for x in xs for y in ys):
        return "x ≥ y"
    if all(x <= y for x in xs for y in ys):
        return "x ≤ y"
    return "x = y or the relation cannot be found"


def poly(r1, r2, v):
    s, p = r1 + r2, r1 * r2
    a = f"{v}²"
    a += f" − {s}{v}" if s > 0 else f" + {-s}{v}" if s < 0 else ""
    a += f" + {p}" if p > 0 else f" − {-p}" if p < 0 else ""
    return a + " = 0"


def q_quadratic(i, n):
    while True:
        xs = R.sample([-6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7, 8], 2)
        ys = R.sample([-7, -5, -4, -3, -2, 1, 2, 3, 4, 5, 6, 9], 2)
        rel = quad_relation(xs, ys)
        if R.random() < 0.7 or rel != "x = y or the relation cannot be found":
            break
    opts = QUAD_OPTS[:]
    if n < 5:
        opts = [o for o in opts if o == rel or o != rel][:n] if rel in opts[:n] else [rel] + [o for o in opts if o != rel][: n - 1]
    return item(i, "quadratic", f"Solve both equations and compare x and y.\n\nI. {poly(xs[0], xs[1], 'x')}\n\nII. {poly(ys[0], ys[1], 'y')}", opts, opts.index(rel),
                f"I factors as (x {'−' if xs[0] > 0 else '+'} {abs(xs[0])})(x {'−' if xs[1] > 0 else '+'} {abs(xs[1])}) = 0, so x = {xs[0]} or {xs[1]}. "
                f"II factors as (y {'−' if ys[0] > 0 else '+'} {abs(ys[0])})(y {'−' if ys[1] > 0 else '+'} {abs(ys[1])}) = 0, so y = {ys[0]} or {ys[1]}. "
                f"Compare every pair: **{rel}**.")


def di_table():
    years = ["2021", "2022", "2023", "2024", "2025"]
    a = [R.randrange(20, 60) * 10 for _ in years]
    b = [R.randrange(20, 60) * 10 for _ in years]
    return years, a, b


def di_code(years, a, b, what):
    lines = [f"Year   {what[0]:>9}  {what[1]:>9}"]
    for y, x, z in zip(years, a, b):
        lines.append(f"{y}   {x:>9}  {z:>9}")
    return "\n".join(lines)


def q_di_set(prefix, n, count):
    """A table and `count` questions on it (like a DI set in an exam)."""
    years, a, b = di_table()
    what = R.choice([("Laptops", "Tablets"), ("Savings", "Loans"), ("Buses", "Trains"), ("Online", "In-store")])
    unit = {"Laptops": "units sold", "Savings": "new accounts", "Buses": "passengers (hundreds)", "Online": "orders"}[what[0]]
    code = di_code(years, a, b, what)
    intro = f"The table shows {unit} by year for {what[0]} and {what[1]}."
    out = []
    gens = []
    i1, i2 = R.sample(range(5), 2)
    gens.append(lambda: (f"{intro}\n\nWhat is the ratio of {what[0]} in {years[i1]} to {what[1]} in {years[i2]}?",
                         Fraction(a[i1], b[i2]), "ratio"))
    j = R.randrange(1, 5)
    gens.append(lambda: (f"{intro}\n\nBy what percent did {what[1]} change from {years[j - 1]} to {years[j]}? (Nearest whole percent.)",
                         round((b[j] - b[j - 1]) / b[j - 1] * 100), "pct"))
    gens.append(lambda: (f"{intro}\n\nWhat is the average of {what[0]} over the five years?", Fraction(sum(a), 5), "avg"))
    k = R.randrange(5)
    gens.append(lambda: (f"{intro}\n\nIn {years[k]}, {what[0]} made up what percent of the two together? (Nearest whole percent.)",
                         round(a[k] / (a[k] + b[k]) * 100), "share"))
    gens.append(lambda: (f"{intro}\n\nIn how many years were {what[0]} more than {what[1]}?", sum(1 for x, z in zip(a, b) if x > z), "count"))
    gens.append(lambda: (f"{intro}\n\nWhat is the total of {what[1]} in {years[0]}, {years[2]} and {years[4]}?", b[0] + b[2] + b[4], "sum"))
    picks = R.sample(gens, count)
    for idx, g in enumerate(picks):
        prompt, ans, kind = g()
        if kind == "ratio":
            gg = math.gcd(a[i1], b[i2])
            right = f"{a[i1] // gg} : {b[i2] // gg}"
            wrong = [f"{b[i2] // gg} : {a[i1] // gg}", f"{a[i1] // gg + 1} : {b[i2] // gg}", f"{a[i2] // math.gcd(a[i2], b[i1])} : {b[i1] // math.gcd(a[i2], b[i1])}", f"{a[i1] // gg} : {b[i2] // gg + 2}"]
            opts, aidx = options_for(right, [w for w in wrong if w != right], n)
            expl = f"{what[0]} in {years[i1]} = {a[i1]}; {what[1]} in {years[i2]} = {b[i2]}. Ratio {a[i1]} : {b[i2]} = **{right}** (divide both by {gg})."
        elif kind == "pct":
            right = f"{abs(ans)}% {'increase' if ans > 0 else 'decrease' if ans < 0 else 'no change'}"
            if ans == 0:
                right = "0% (no change)"
            wrong = [f"{abs(ans) + 5}% increase", f"{abs(ans) + 3}% decrease", f"{abs(round((b[j] - b[j - 1]) / b[j] * 100))}% {'increase' if ans > 0 else 'decrease'}", f"{abs(ans)}% {'decrease' if ans > 0 else 'increase'}", f"{abs(ans) + 8}% increase"]
            opts, aidx = options_for(right, [w for w in wrong if w != right], n)
            expl = f"{what[1]}: {b[j - 1]} in {years[j - 1]}, {b[j]} in {years[j]}. Change = {b[j] - b[j - 1]}. On the earlier value: {b[j] - b[j - 1]} ÷ {b[j - 1]} × 100 ≈ **{right}**."
        elif kind == "avg":
            opts, aidx = numeric(ans, n, [ans + 10, ans - 10, Fraction(sum(b), 5), ans + 20])
            expl = f"Sum of {what[0]} = {' + '.join(map(str, a))} = {sum(a)}. Average = {sum(a)} ÷ 5 = **{fmt(ans)}**."
        elif kind == "share":
            opts, aidx = numeric(ans, n, [100 - ans, ans + 4, ans - 4, ans + 9], lambda v: f"{fmt(v)}%")
            expl = f"In {years[k]}: {what[0]} {a[k]}, {what[1]} {b[k]}, together {a[k] + b[k]}. Share = {a[k]} ÷ {a[k] + b[k]} × 100 ≈ **{ans}%**."
        elif kind == "count":
            opts, aidx = options_for(str(ans), [str(v) for v in range(6) if v != ans], n)
            yrs = [y for y, x, z in zip(years, a, b) if x > z]
            expl = f"Compare row by row. {what[0]} is higher in {', '.join(yrs) if yrs else 'no year'}: **{ans}** year{'s' if ans != 1 else ''}."
        else:
            opts, aidx = numeric(ans, n, [ans + 20, ans - 30, a[0] + a[2] + a[4], ans + 100])
            expl = f"{what[1]}: {b[0]} + {b[2]} + {b[4]} = **{ans}**."
        out.append(item(f"{prefix}-{idx + 1}", "data-interpretation", prompt, opts, aidx, expl, code=code))
    return out


# ---------------------------------------------------------------- Reasoning

ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def shift(word, k):
    return "".join(ALPHA[(ALPHA.index(c) + k) % 26] for c in word)


WORDS = ["PAPER", "MONEY", "TRAIN", "BRICK", "CLOUD", "PLANT", "STORE", "LIGHT", "WATER", "BRAIN", "SMILE", "GRAPE", "HOUSE", "CHAIR"]


def q_coding(i, n):
    w1, w2 = R.sample(WORDS, 2)
    kind = R.choice(["shift", "shift", "reverse_shift", "alt"])
    if kind == "shift":
        k = R.choice([1, 2, 3, -1, -2])
        c1, c2 = shift(w1, k), shift(w2, k)
        rule = f"each letter moves {abs(k)} place{'s' if abs(k) > 1 else ''} {'forward' if k > 0 else 'back'} in the alphabet"
        wrong = [shift(w2, k + 1), shift(w2, -k), shift(w2, k)[::-1], shift(w2[::-1], k)]
    elif kind == "reverse_shift":
        k = R.choice([1, 2])
        c1, c2 = shift(w1[::-1], k), shift(w2[::-1], k)
        rule = f"the word is written backwards and each letter moves {k} place{'s' if k > 1 else ''} forward"
        wrong = [shift(w2, k), shift(w2[::-1], k + 1), shift(w2[::-1], -k), w2[::-1]]
    else:
        c1 = "".join(shift(ch, 1 if j % 2 == 0 else -1) for j, ch in enumerate(w1))
        c2 = "".join(shift(ch, 1 if j % 2 == 0 else -1) for j, ch in enumerate(w2))
        rule = "letters in odd positions move 1 forward and letters in even positions move 1 back"
        wrong = ["".join(shift(ch, -1 if j % 2 == 0 else 1) for j, ch in enumerate(w2)), shift(w2, 1), shift(w2, -1), c2[::-1]]
    opts, ans = options_for(c2, [w for w in wrong if w != c2], n)
    steps = ", ".join(f"{a}→{b}" for a, b in zip(w1, c1))
    return item(i, "coding-decoding", f"In a certain code, {w1} is written as {c1}. How is {w2} written in that code?", opts, ans,
                f"Compare letter by letter: {steps}. So {rule}. Applying it to {w2} gives **{c2}**.")


DIRS = {"north": (0, 1), "south": (0, -1), "east": (1, 0), "west": (-1, 0)}
RIGHT = {"north": "east", "east": "south", "south": "west", "west": "north"}
LEFT = {v: k for k, v in RIGHT.items()}


def compass(dx, dy):
    ns = "north" if dy > 0 else "south" if dy < 0 else ""
    ew = "east" if dx > 0 else "west" if dx < 0 else ""
    return (ns + "-" + ew) if ns and ew else ns or ew


def q_direction(i, n):
    while True:
        moves = []
        facing = R.choice(list(DIRS))
        x = y = 0
        steps = []
        for k in range(R.choice([3, 4])):
            d = R.choice([3, 4, 5, 6, 8, 10, 12])
            if k > 0:
                turn = R.choice(["left", "right"])
                facing = LEFT[facing] if turn == "left" else RIGHT[facing]
                steps.append(f"turns {turn} and walks {d} m")
            else:
                steps.append(f"walks {d} m {facing}")
            x += DIRS[facing][0] * d
            y += DIRS[facing][1] * d
        dist = math.hypot(x, y)
        if (x or y) and abs(dist - round(dist)) < 1e-9:
            break
    who = R.choice(NAMES)
    right = f"{int(round(dist))} m {compass(x, y)}"
    wrong = [f"{abs(x) + abs(y)} m {compass(x, y)}", f"{int(round(dist))} m {compass(-x, -y)}", f"{int(round(dist)) + 2} m {compass(x, y)}",
             f"{int(round(dist))} m {compass(y, x) or compass(x, y)}", f"{int(round(dist)) + 4} m {compass(-x, y) or 'north'}"]
    opts, ans = options_for(right, [w for w in wrong if w != right], n)
    return item(i, "direction", f"{who} {', then '.join(steps)}. How far, and in which direction, is {who} from the starting point?", opts, ans,
                f"Track east (+x) and north (+y). After every move: x = {x}, y = {y}. "
                + (f"Straight-line distance = √({x}² + {y}²) = **{right.split(' m')[0]} m**, " if x and y else f"The distance is **{right.split(' m')[0]} m**, ")
                + f"towards the **{compass(x, y)}**. Adding the walked distances ({sum(int(s.split(' m')[0].split()[-1]) for s in steps)} m) is the usual slip.")


def q_ranking(i, n):
    kind = R.choice(["row", "row", "between"])
    who = R.choice(NAMES)
    if kind == "row":
        l, r = R.randint(7, 25), R.randint(7, 25)
        total = l + r - 1
        right = str(total)
        wrong = [str(l + r), str(l + r + 1), str(total - 2), str(abs(l - r) + 1)]
        prompt = f"In a row of students, {who} is {ordinal(l)} from the left and {ordinal(r)} from the right. How many students are in the row?"
        expl = f"{who} is counted in both positions, so total = {l} + {r} − 1 = **{total}**."
    else:
        a, b = R.sample(NAMES, 2)
        total = R.randint(30, 50)
        pa = R.randint(5, 14)
        pb_right = R.randint(5, 14)
        pb = total - pb_right + 1
        if pb <= pa + 1:
            return q_ranking(i, n)
        between = pb - pa - 1
        right = str(between)
        wrong = [str(between + 1), str(between - 1), str(pb - pa + 1), str(total - pa - pb_right)]
        prompt = f"In a row of {total} people facing north, {a} is {ordinal(pa)} from the left and {b} is {ordinal(pb_right)} from the right. How many people stand between them?"
        expl = f"{b} is {ordinal(pb_right)} from the right, so {total} − {pb_right} + 1 = {ordinal(pb)} from the left. Between {ordinal(pa)} and {ordinal(pb)}: {pb} − {pa} − 1 = **{between}**."
    opts, ans = options_for(right, [w for w in wrong if w != right and int(w) > 0], n)
    return item(i, "ranking", prompt, opts, ans, expl)


def ordinal(k):
    return f"{k}{'th' if 10 <= k % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(k % 10, 'th')}"


def q_letters(i, n):
    start = R.randrange(0, 6)
    step = R.choice([2, 3, 4, 5])
    seq = [ALPHA[start + k * step] for k in range(5) if start + k * step < 26]
    if len(seq) < 5:
        return q_letters(i, n)
    right = seq[4]
    wrong = [ALPHA[min(25, start + 4 * step + 1)], ALPHA[start + 4 * step - 1], ALPHA[min(25, start + 4 * step + step)], ALPHA[start + 3 * step + 1]]
    opts, ans = options_for(right, [w for w in wrong if w != right], n)
    pos = ", ".join(f"{c} ({ALPHA.index(c) + 1})" for c in seq[:4])
    return item(i, "letter-series", f"What comes next? {', '.join(seq[:4])}, ?", opts, ans,
                f"Use letter positions: {pos}. Each step adds {step}, so the next is {ALPHA.index(seq[3]) + 1} + {step} = {ALPHA.index(right) + 1} = **{right}**.")


BLOOD = [
    ("Pointing to a man, {a} said, \"His mother is the only daughter of my mother.\" How is the man related to {a}?", "Son",
     ["Brother", "Nephew", "Father", "Cousin"], "The only daughter of {a}'s mother is {a} herself. So {a} is the man's mother, and he is her **son**."),
    ("{a} is the brother of {b}. {c} is the father of {a}. {d} is the mother of {c}. How is {b} related to {d}?", "Grandchild",
     ["Child", "Niece", "Sibling", "Cannot be decided"], "{c} is the father of {a} and {b} (they are siblings). {d} is {c}'s mother, so {b} is {d}'s **grandchild**. {b}'s gender is not given, so \"grandchild\" is the safe answer."),
    ("Introducing a woman, {a} (a man) said, \"She is the wife of the only son of my father.\" How is the woman related to {a}?", "Wife",
     ["Sister", "Sister-in-law", "Mother", "Daughter-in-law"], "The only son of {a}'s father is {a} himself. So she is **{a}'s wife**."),
    ("{a} is the sister of {b}. {b} is the son of {c}. {c} is the only son of {d}. How is {a} related to {d}?", "Granddaughter",
     ["Daughter", "Niece", "Sister", "Grandson"], "{b} is {c}'s son and {a} is {b}'s sister, so {a} is {c}'s daughter. {c} is {d}'s son, so {a} is {d}'s **granddaughter**."),
    ("{a}'s mother is the sister of {b}'s father. How is {b} related to {a}?", "Cousin",
     ["Brother", "Nephew", "Uncle", "Son"], "{a}'s mother and {b}'s father are siblings, so their children are **cousins**."),
    ("{a} (a woman) said to {b}, \"Your father's sister is my mother.\" How is {a} related to {b}?", "Cousin",
     ["Sister", "Aunt", "Niece", "Mother"], "{a}'s mother is {b}'s father's sister, i.e. {b}'s aunt. A child of your aunt is your **cousin**."),
    ("{a} is the husband of {b}. {c} is the daughter of {b}. {d} is the brother of {a}. How is {c} related to {d}?", "Niece",
     ["Daughter", "Sister", "Cousin", "Aunt"], "{c} is the daughter of {b} and so of her husband {a}. {d} is {a}'s brother, so {c} is {d}'s **niece**."),
    ("Pointing to a photo, {a} (a man) said, \"Her father is the only son of my grandfather.\" How is the girl in the photo related to {a}?", "Sister",
     ["Cousin", "Daughter", "Niece", "Mother"], "The only son of {a}'s grandfather is {a}'s father. The girl's father is {a}'s father, so she is **{a}'s sister**."),
]


def q_blood(i, n, k):
    t, right, wrong, expl = BLOOD[k % len(BLOOD)]
    names = dict(zip("abcd", R.sample(NAMES, 4)))
    opts, ans = options_for(right, wrong, n)
    return item(i, "blood-relations", t.format(**names), opts, ans, expl.format(**names))


# Syllogisms: model-checked over the 7 Venn regions of three sets (each non-empty).
REGIONS = [r for r in itertools.product([0, 1], repeat=3) if any(r)]  # membership in (A, B, C)


def holds(stmt, model):
    q, x, y = stmt
    xs = [r for r in REGIONS if r[x] and model[r]]
    both = [r for r in xs if r[y]]
    if q == "all":
        return all(r[y] for r in xs)
    if q == "no":
        return not both
    if q == "some":
        return bool(both)
    if q == "somenot":
        return any(not r[y] for r in xs)
    raise ValueError(q)


def models():
    for bits in itertools.product([0, 1], repeat=len(REGIONS)):
        m = dict(zip(REGIONS, bits))
        if all(any(m[r] for r in REGIONS if r[s]) for s in range(3)):
            yield m


MODELS = list(models())


def say(stmt, nouns):
    q, x, y = stmt
    X, Y = nouns[x], nouns[y]
    return {"all": f"All {X} are {Y}.", "no": f"No {X} are {Y}.",
            "some": f"Some {X} are {Y}.", "somenot": f"Some {X} are not {Y}."}[q]


SYL_OPTS = ["Only I follows", "Only II follows", "Either I or II follows", "Neither I nor II follows", "Both I and II follow"]


def syl_verdict(prem, c1, c2):
    ms = [m for m in MODELS if all(holds(p, m) for p in prem)]
    f1 = all(holds(c1, m) for m in ms)
    f2 = all(holds(c2, m) for m in ms)
    if f1 and f2:
        return "Both I and II follow"
    if f1:
        return "Only I follows"
    if f2:
        return "Only II follows"
    either = all(holds(c1, m) != holds(c2, m) for m in ms)
    return "Either I or II follows" if either else "Neither I nor II follows"


NOUNS = [("pens", "books", "bags"), ("cups", "plates", "spoons"), ("doctors", "singers", "runners"), ("cars", "trucks", "bikes"),
         ("lamps", "chairs", "tables"), ("roses", "lilies", "trees"), ("coins", "notes", "cards"), ("cats", "dogs", "birds")]


def q_syllogism(i, n):
    qs = ["all", "some", "no", "all", "some"]
    while True:
        prem = [(R.choice(qs), 0, 1), (R.choice(qs), 1, 2)]
        cands = [(q, x, y) for q in ["all", "some", "no", "somenot"] for x in range(3) for y in range(3) if x != y]
        c1, c2 = R.sample(cands, 2)
        if R.random() < 0.3:  # sometimes offer a complementary pair
            x, y = R.sample(range(3), 2)
            c1, c2 = ("some", x, y), ("no", x, y)
        v = syl_verdict(prem, c1, c2)
        if v != "Neither I nor II follows" or R.random() < 0.3:
            break
    nouns = R.choice(NOUNS)
    opts = SYL_OPTS[:] if n >= 5 else ([v] + [o for o in SYL_OPTS if o != v][: n - 1])
    if n < 5:
        R.shuffle(opts)
    prompt = (f"Statements: {say(prem[0], nouns)} {say(prem[1], nouns)}\n\n"
              f"Conclusions: I. {say(c1, nouns)} II. {say(c2, nouns)}\n\nTaking the statements as true, which conclusions follow?")
    ms = [m for m in MODELS if all(holds(p, m) for p in prem)]
    why = []
    for label, c in (("I", c1), ("II", c2)):
        if all(holds(c, m) for m in ms):
            why.append(f"{label} is true in every possible diagram of the statements, so it follows.")
        else:
            why.append(f"{label} does not have to be true: a diagram can satisfy both statements without it.")
    if v == "Either I or II follows":
        why.append("But I and II are a complementary pair on the same two groups: exactly one of them is always true.")
    return item(i, "syllogism", prompt, opts, opts.index(v), " ".join(why) + f" Answer: **{v}**.")


# Inequalities on a chain like P > Q ≥ R = S < T.
OPS = [">", "≥", "=", "<", "≤"]


def chain_relation(letters, ops, a, b):
    """Relation of letters[a] to letters[b] implied by the chain, or None."""
    i, j = sorted((a, b))
    seg = ops[i:j]
    if all(o in (">", "≥", "=") for o in seg):
        rel = ">" if ">" in seg else "≥" if "≥" in seg else "="
    elif all(o in ("<", "≤", "=") for o in seg):
        rel = "<" if "<" in seg else "≤" if "≤" in seg else "="
    else:
        return None
    if a > b:
        rel = {">": "<", "<": ">", "≥": "≤", "≤": "≥", "=": "="}[rel]
    return rel


def implies(known, claim):
    if known is None:
        return False
    ok = {">": {">", "≥"}, "<": {"<", "≤"}, "=": {"=", "≥", "≤"}, "≥": {"≥"}, "≤": {"≤"}}
    return claim in ok[known]


def q_inequality(i, n):
    while True:
        letters = R.sample("PQRSTUVWJKLM", 5)
        ops = [R.choice(OPS) for _ in range(4)]
        a, b = R.sample(range(5), 2)
        c, d = R.sample(range(5), 2)
        r1 = R.choice([">", "<", "≥", "≤", "="])
        r2 = R.choice([">", "<", "≥", "≤", "="])
        if R.random() < 0.25:  # either-or pair
            c, d = a, b
            k = chain_relation(letters, ops, a, b)
            if k in ("≥", "≤"):
                r1, r2 = (">" if k == "≥" else "<"), "="
        k1, k2 = chain_relation(letters, ops, a, b), chain_relation(letters, ops, c, d)
        f1, f2 = implies(k1, r1), implies(k2, r2)
        if f1 and f2:
            v = "Both I and II follow"
        elif f1:
            v = "Only I follows"
        elif f2:
            v = "Only II follows"
        elif (a, b) == (c, d) and k1 in ("≥", "≤") and {r1, r2} == {">" if k1 == "≥" else "<", "="}:
            v = "Either I or II follows"
        else:
            v = "Neither I nor II follows"
        if (a, b) != (c, d) or v == "Either I or II follows":
            break
    stmt = letters[0] + "".join(f" {o} {l}" for o, l in zip(ops, letters[1:]))
    opts = SYL_OPTS[:] if n >= 5 else ([v] + [o for o in SYL_OPTS if o != v][: n - 1])
    if n < 5:
        R.shuffle(opts)
    def why(k, x, y, r, label):
        if k is None:
            return f"For {label} ({letters[x]} {r} {letters[y]}): the signs between {letters[x]} and {letters[y]} point both ways, so no relation can be found."
        return (f"For {label}: the chain gives {letters[x]} {k} {letters[y]}, so {letters[x]} {r} {letters[y]} "
                + ("follows." if implies(k, r) else "does not have to be true."))
    expl = why(k1, a, b, r1, "I") + " " + why(k2, c, d, r2, "II")
    if v == "Either I or II follows":
        expl += f" Together, {letters[a]} {r1} {letters[b]} and {letters[a]} {r2} {letters[b]} cover {letters[a]} {k1} {letters[b]}, so one of them must be true."
    return item(i, "inequality", f"Statement: {stmt}\n\nConclusions: I. {letters[a]} {r1} {letters[b]} II. {letters[c]} {r2} {letters[d]}\n\nWhich conclusions follow?",
                opts, opts.index(v), expl + f" Answer: **{v}**.")


# Seating: five or six people in a row facing north; clues added until one arrangement is left.

def seating_set(prefix, n, size, count):
    people = R.sample(NAMES, size)
    truth = people[:]
    R.shuffle(truth)
    pos = {p: k for k, p in enumerate(truth)}  # 0 = left end

    def clue_pool():
        out = []
        for a in people:
            for b in people:
                if a == b:
                    continue
                d = pos[b] - pos[a]
                if d == 1:
                    out.append((f"{a} sits immediately to the left of {b}.", lambda p, a=a, b=b: p[b] - p[a] == 1))
                if d == 2:
                    out.append((f"{a} sits second to the left of {b}.", lambda p, a=a, b=b: p[b] - p[a] == 2))
                if abs(d) == 2 and a < b:
                    out.append((f"Exactly one person sits between {a} and {b}.", lambda p, a=a, b=b: abs(p[a] - p[b]) == 2))
                if abs(d) > 1 and a < b:
                    out.append((f"{a} does not sit next to {b}.", lambda p, a=a, b=b: abs(p[a] - p[b]) > 1))
            if pos[a] in (0, size - 1):
                out.append((f"{a} sits at one of the ends.", lambda p, a=a: p[a] in (0, size - 1)))
            else:
                out.append((f"{a} does not sit at an end.", lambda p, a=a: p[a] not in (0, size - 1)))
        R.shuffle(out)
        return out

    perms = [dict(zip(p, range(size))) for p in itertools.permutations(people)]
    clues = []
    live = perms
    for text, f in clue_pool():
        nxt = [p for p in live if f(p)]
        if len(nxt) < len(live):
            clues.append((text, f))
            live = nxt
        if len(live) == 1:
            break
    if len(live) != 1:
        return seating_set(prefix, n, size, count)
    assert live[0] == pos
    clue_text = "\n".join(f"- {t}" for t, _ in clues)
    code = f"{size} people sit in a row, all facing north.\n" + clue_text.replace("- ", "• ")
    order = " – ".join(truth)
    qs = []
    mid = size // 2
    gens = [
        (f"Who sits {'in the middle' if size % 2 else 'third from the left'}?", truth[mid] if size % 2 else truth[2]),
        ("Who sits at the right end?", truth[-1]),
        ("Who sits at the left end?", truth[0]),
        (f"Who sits immediately to the right of {truth[1]}?", truth[2]),
        (f"Who sits second to the left of {truth[-1]}?", truth[-3]),
        (f"How many people sit between {truth[0]} and {truth[-2]}?", str(size - 3)),
        (f"Who sits immediately to the left of {truth[3]}?", truth[2] if size > 3 else truth[0]),
        (f"Who sits immediately to the right of {truth[0]}?", truth[1]),
        ("Who sits second from the right end?", truth[-2]),
        (f"Who sits second to the right of {truth[1]}?", truth[3]),
    ]
    R.shuffle(gens)
    used = set()
    for q, right in gens:
        if len(qs) == count:
            break
        if right in used:
            continue
        used.add(right)
        if right.isdigit():
            wrong = [str(k) for k in range(size) if str(k) != right]
        else:
            wrong = [p for p in people if p != right and p not in q]
        R.shuffle(wrong)
        opts, ans = options_for(right, wrong, min(n, len(wrong) + 1))
        qs.append(item(f"{prefix}-{len(qs) + 1}", "seating", f"Read the clues in the box, then answer. {q}", opts, ans,
                       f"Placing the clues one by one leaves a single order, left to right: **{order}**. So the answer is **{right}**.", code=code))
    if len(qs) < count:
        raise ValueError("too few seating questions")
    return qs


# ---------------------------------------------------------------- Output

def y(v):
    return json.dumps(v, ensure_ascii=False)


def write_set(path, title, summary, items):
    lines = [f"title: {y(title)}", f"summary: {y(summary)}", "items:"]
    for it in items:
        first = True
        for k, v in it.items():
            lead = "  - " if first else "    "
            first = False
            if k == "options":
                lines.append(f"{lead}options:")
                lines.extend(f"      - {y(o)}" for o in v)
            elif isinstance(v, int):
                lines.append(f"{lead}{k}: {v}")
            else:
                lines.append(f"{lead}{k}: {y(v)}")
        lines.append("")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines).rstrip() + "\n")


def retry(g, *args):
    """Some random draws leave too few distinct wrong options; draw again."""
    for _ in range(50):
        try:
            return g(*args)
        except ValueError:
            continue
    raise RuntimeError(f"{g.__name__} kept failing")


def many(prefix, gens, n):
    return [retry(g, f"{prefix}-{k + 1}", n) for k, g in enumerate(gens)]


def main(root):
    t = root + "/tracks/aptitude"
    import os
    os.makedirs(t + "/basic/practice", exist_ok=True)
    os.makedirs(t + "/intermediate/practice", exist_ok=True)
    os.makedirs(t + "/advanced/practice", exist_ok=True)
    N = 4
    write_set(t + "/basic/practice/01-percentages-and-ratios.yaml", "Percentages and ratios", "Percent of, percent change, successive changes, sharing in a ratio.",
              many("apt-b-pr", [q_percent_of, q_percent_of, q_percent_change, q_percent_change, q_successive, q_successive, q_ratio_share, q_ratio_share, q_ratio_chain, q_ratio_chain, q_fraction, q_fraction], N))
    write_set(t + "/basic/practice/02-profit-and-interest.yaml", "Profit, loss and interest", "Markups, discounts, simple and compound interest.",
              many("apt-b-pi", [q_profit, q_profit, q_profit, q_profit_sp, q_profit_sp, q_si, q_si, q_si_rate, q_si_rate, q_ci, q_ci, q_ci], N))
    write_set(t + "/basic/practice/03-series-and-simplification.yaml", "Number series and simplification", "Find the next term and simplify without a calculator.",
              many("apt-b-ns", [q_series] * 7 + [q_simplify] * 5, N))
    write_set(t + "/basic/practice/04-coding-directions-ranking.yaml", "Coding, directions and ranking", "Letter codes, walking directions, positions in a row and letter series.",
              many("apt-b-cd", [q_coding] * 4 + [q_direction] * 3 + [q_ranking] * 3 + [q_letters] * 2, N))
    write_set(t + "/intermediate/practice/01-averages-and-ages.yaml", "Averages and ages", "Adding to an average, a missing value, and age ratios.",
              many("apt-i-aa", [q_average] * 4 + [q_average_missing] * 4 + [q_ages] * 4, N))
    write_set(t + "/intermediate/practice/02-time-work-speed.yaml", "Time, work and speed", "Working together, pipes and leaks, trains, average and relative speed.",
              many("apt-i-tw", [q_work] * 3 + [q_pipes] * 2 + [q_train] * 3 + [q_avg_speed] * 2 + [q_relative] * 2, N))
    write_set(t + "/intermediate/practice/03-quadratic-comparisons.yaml", "Quadratic comparisons", "Solve two quadratics and compare their roots, as in bank exams.",
              many("apt-i-qe", [q_quadratic] * 10, 5))
    write_set(t + "/intermediate/practice/04-syllogisms-and-inequalities.yaml", "Syllogisms and inequalities", "Which conclusions must follow from the statements.",
              many("apt-i-si", [q_syllogism] * 6 + [q_inequality] * 6, 5))
    write_set(t + "/intermediate/practice/05-blood-relations.yaml", "Blood relations", "Work out family relations from a short statement.",
              [q_blood(f"apt-i-br-{k + 1}", N, k) for k in range(8)])
    write_set(t + "/advanced/practice/01-seating-arrangements.yaml", "Seating arrangements", "Place everyone in a row from the clues, then answer.",
              retry(seating_set, "apt-a-sa1", 5, 5, 4) + retry(seating_set, "apt-a-sa2", 5, 6, 4))
    write_set(t + "/advanced/practice/02-data-interpretation.yaml", "Data interpretation", "Ratios, percent change, averages and shares from a table.",
              retry(q_di_set, "apt-a-di1", 4, 5) + retry(q_di_set, "apt-a-di2", 4, 5))

    # The banking mock: Quant 35 and Reasoning 35 inline (fresh questions); English refs.
    quant = (many("ibps-q-sim", [q_simplify] * 3 + [q_fraction] * 2, 5) + many("ibps-q-ns", [q_series] * 5, 5)
             + many("ibps-q-qe", [q_quadratic] * 5, 5) + retry(q_di_set, "ibps-q-di", 5, 5)
             + many("ibps-q-ar", [q_percent_change, q_successive, q_ratio_share, q_ratio_chain, q_profit, q_profit_sp, q_si, q_ci, q_average, q_average_missing, q_ages, q_work, q_pipes, q_train, q_avg_speed], 5))
    reason = (retry(seating_set, "ibps-r-sa1", 5, 5, 5) + retry(seating_set, "ibps-r-sa2", 5, 6, 5)
              + many("ibps-r-sy", [q_syllogism] * 5, 5) + many("ibps-r-iq", [q_inequality] * 5, 5)
              + many("ibps-r-cd", [q_coding] * 4, 5) + [q_blood(f"ibps-r-br-{k + 1}", 5, k + 3) for k in range(3)]
              + many("ibps-r-dir", [q_direction] * 3, 5) + many("ibps-r-rk", [q_ranking] * 3 + [q_letters] * 2, 5))
    assert len(quant) == 35, len(quant)
    assert len(reason) == 35, len(reason)
    return quant, reason


def write_mock(path, quant, reason, english_refs):
    def block(items):
        out = []
        for it in items:
            first = True
            for k, v in it.items():
                lead = "      - " if first else "        "
                first = False
                if k == "options":
                    out.append(f"{lead}options:")
                    out.extend(f"          - {y(o)}" for o in v)
                elif isinstance(v, int):
                    out.append(f"{lead}{k}: {v}")
                else:
                    out.append(f"{lead}{k}: {y(v)}")
        return out

    lines = [
        f"title: {y('Bank PO prelims mock 1')}",
        f"summary: {y('100 questions in three sections of 20 minutes each, with a quarter mark off for each wrong answer.')}",
        "track: exam-banking",
        "negative: 0.25",
        "sections:",
        f"  - title: {y('English Language')}",
        "    minutes: 20",
        "    marks: 30",
        "    items:",
    ]
    lines += [f"      - ref: {r}" for r in english_refs]
    lines += [f"  - title: {y('Quantitative Aptitude')}", "    minutes: 20", "    marks: 30", "    items:"] + block(quant)
    lines += [f"  - title: {y('Reasoning Ability')}", "    minutes: 20", "    marks: 40", "    items:"] + block(reason)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    root = sys.argv[1]
    quant, reason = main(root)
    refs = [l.strip() for l in open(sys.argv[2]) if l.strip()]
    assert len(refs) == 30, len(refs)
    import os
    os.makedirs(root + "/mocks", exist_ok=True)
    write_mock(root + "/mocks/01-bank-po-prelims-1.yaml", quant, reason, refs)
    print("ok")
