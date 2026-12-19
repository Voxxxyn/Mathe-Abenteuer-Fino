/* Each station has its own resumable cursor. Store numbers only, never story HTML. */
(function (root) {
  "use strict";
  const titles = ["Plus & Minus", "Euro & Cent", "Geldgeschichten"];
  const fresh = () => ({
    speech: false,
    lanes: titles.map(() => ({
      seed: Math.floor(Math.random() * 1e9),
      done: 0,
      wrong: 0,
      step: 0,
    })),
  });
  const euro = (n) =>
    Math.floor(n / 100) + "," + String(n % 100).padStart(2, "0") + " €";
  function parse(text, unit) {
    const value = text.trim();
    if (unit === "yes")
      return value === "Ja" ? true : value === "Nein" ? false : null;
    if (unit !== "€") return /^\d{1,4}$/.test(value) ? Number(value) : null;
    if (!/^\d{1,4}([,.]\d{1,2})?$/.test(value)) return null;
    const [whole, cents = ""] = value.split(/[,.]/);
    return Number(whole) * 100 + Number(cents.padEnd(2, "0"));
  }
  function question(index, lane) {
    let seed = (lane.seed + Math.imul(lane.done, 2654435761)) >>> 0;
    const pick = (low, high) => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return low + Math.floor((seed / 4294967296) * (high - low + 1));
    };
    const step = (label, answer, hint, unit = "€") => ({
      label: label.split("_")[0],
      suffix: label.split("_")[1] || "",
      answer,
      hint,
      unit,
    });
    const story = (title, text, ...steps) => ({ title, text, steps });
    if (index < 2) {
      const money = index === 1,
        sub = lane.done % 2 === 1;
      const max = money ? (lane.done % 4 < 2 ? 5000 : 100000) : 1000;
      const total = pick(money ? 500 : 300, max);
      const part = pick(money ? 25 : 100, total - (money ? 25 : 100));
      const a = sub ? total : total - part,
        answer = sub ? total - part : total;
      const format = money ? euro : String,
        op = sub ? "−" : "+";
      const split = money ? 100 : 10;
      const rest = part % split;
      const hint =
        rest && part > rest
          ? "Rechne zuerst " +
            format(a) +
            " " +
            op +
            " " +
            format(part - rest) +
            ". Dann rechne mit " +
            format(rest) +
            " weiter."
          : money
            ? "Rechne in Cent. 100 Cent sind ein Euro."
            : "Zerlege die Zahlen in Hunderter, Zehner und Einer.";
      return story(
        titles[index],
        format(a) + " " + op + " " + format(part) + " = ?",
        step("Ergebnis", answer, hint, money ? "€" : ""),
      );
    }
    const who = ["Mila", "Ben", "Lina", "Sam", "Noah", "Aylin"][pick(0, 5)];
    const n = pick(2, 4),
      m = pick(2, 3),
      p = pick(3, 8) * 50,
      q = pick(2, 7) * 50;
    const sum = n * p + m * q;
    const items =
      n +
      " Bücher für je " +
      euro(p) +
      " und " +
      m +
      " Spiele für je " +
      euro(q);
    const books = step(
      "Die Bücher kosten zusammen",
      n * p,
      n + " × " + euro(p),
    );
    const games = step(
      "Die Spiele kosten zusammen",
      m * q,
      m + " × " + euro(q),
    );
    switch (lane.done % 5) {
      case 0: {
        const a = pick(5, 18) * 10,
          b = pick(10, 25) * 10,
          c = pick(3, 15) * 10,
          d = pick(15, 35) * 10;
        return story(
          "Taschengeld",
          who +
            " kauft am Montag einen Apfel für " +
            euro(a) +
            ", am Mittwoch ein Eis für " +
            euro(b) +
            ", am Freitag einen Sticker für " +
            euro(c) +
            " und am Samstag ein Heft für " +
            euro(d) +
            ". Wie viel ist das insgesamt?",
          step(
            "Montag und Mittwoch zusammen",
            a + b,
            "Addiere die ersten beiden Preise.",
          ),
          step(
            "Freitag und Samstag zusammen",
            c + d,
            "Addiere Sticker und Heft.",
          ),
          step(
            who + " hat insgesamt_ ausgegeben",
            a + b + c + d,
            "Addiere die beiden Teilsummen.",
          ),
        );
      }
      case 1: {
        const paid = (Math.floor(sum / 1000) + 1) * 1000;
        return story(
          "Wechselgeld",
          who +
            " kauft " +
            items +
            ". An der Kasse gibt " +
            who +
            " " +
            euro(paid) +
            ". Wie viel Geld gibt es zurück?",
          books,
          games,
          step(
            "Alles zusammen kostet",
            sum,
            "Addiere die beiden Preise für Bücher und Spiele zusammen.",
          ),
          step(
            who + " bekommt_ zurück",
            paid - sum,
            "Ziehe die Gesamtkosten vom bezahlten Betrag ab.",
          ),
        );
      }
      case 2: {
        const cost = sum + pick(-2, 3) * 50;
        return story(
          "Flohmarkt",
          who +
            " verkauft " +
            items +
            ". Ein Roller kostet " +
            euro(cost) +
            ". Reicht das Geld dafür?",
          step("Einnahmen für die Bücher", n * p, books.hint),
          step("Einnahmen für die Spiele", m * q, games.hint),
          step(
            who + " nimmt insgesamt_ ein",
            sum,
            "Zähle beide Einnahmen zusammen.",
          ),
          step(
            "Reicht das Geld für den Roller?",
            sum >= cost,
            "Auch wenn es genau passt, reicht das Geld.",
            "yes",
          ),
        );
      }
      case 3: {
        const price = pick(10, 18) * 5,
          other = pick(12, 20) * 5,
          total = n * price + m * other;
        return story(
          "Beim Bäcker",
          who +
            " bezahlt " +
            euro(total) +
            " für " +
            n +
            " Brötchen zu je " +
            euro(price) +
            " und " +
            m +
            " Brezeln. Was kostet eine Brezel?",
          step(
            "Die Brötchen kosten zusammen",
            n * price,
            n + " × " + euro(price),
          ),
          step(
            "Alle Brezeln kosten zusammen",
            m * other,
            "Ziehe den Preis der Brötchen vom Gesamtpreis ab.",
          ),
          step(
            "Eine Brezel kostet",
            other,
            "Teile den Rest in Cent durch " + m + ".",
          ),
        );
      }
      default: {
        const pen = pick(21, 32) * 10,
          count = Math.floor(1000 / pen),
          left = 1000 - count * pen,
          extra = pick(5, 18) * 10;
        return story(
          "Im Schreibwarenladen",
          who +
            " hat 10,00 € und kauft so viele Stifte wie möglich. Ein Stift kostet " +
            euro(pen) +
            ". Reicht der Rest für einen Radiergummi für " +
            euro(extra) +
            "?",
          step(
            who + " kauft_ Stifte",
            count,
            "Addiere den Preis mehrmals. Bleibe bei höchstens 10 Euro.",
            "Stifte",
          ),
          step(
            "Alle Stifte kosten zusammen",
            count * pen,
            "Multipliziere die Anzahl mit dem Preis.",
          ),
          step(
            "So viel bleibt übrig",
            left,
            "Ziehe die Kosten von 10 Euro ab.",
          ),
          step(
            "Reicht der Rest für den Radiergummi?",
            left >= extra,
            "Vergleiche das Restgeld mit dem Preis.",
            "yes",
          ),
        );
      }
    }
  }
  function valid(value) {
    const exact = (obj, keys) =>
      obj &&
      !Array.isArray(obj) &&
      typeof obj === "object" &&
      Object.keys(obj).sort().join(" ") === keys &&
      Object.keys(obj).every((k) => !k.includes(" "));
    return (
      exact(value, "lanes speech") &&
      typeof value.speech === "boolean" &&
      Array.isArray(value.lanes) &&
      value.lanes.length === 3 &&
      value.lanes.every(
        (lane, i) =>
          exact(lane, "done seed step wrong") &&
          Object.values(lane).every(
            (x) => Number.isSafeInteger(x) && x >= 0 && x <= 1e9,
          ) &&
          lane.step < question(i, lane).steps.length,
      )
    );
  }
  const api = { fresh, question, titles, euro, parse, valid };
  if (typeof module !== "undefined") module.exports = api;
  else root.Market = api;
})(typeof window !== "undefined" ? window : globalThis);
