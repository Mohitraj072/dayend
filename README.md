# DayEnd

[![Tests](https://github.com/Mohitraj072/dayend/actions/workflows/tests.yml/badge.svg)](https://github.com/Mohitraj072/dayend/actions/workflows/tests.yml)

Bakeries throw away good food at closing time. DayEnd lets them sell it for less, and customers collect it before the shutter comes down.

**[Try it live](https://dayend-jade.vercel.app)**: press **Try as a customer** or **Try as a bakery**. No sign-up needed. The first page can take about a minute, because the free server sleeps when nobody visits.

A full-stack student project: React and TypeScript, Flask, and PostgreSQL.

![DayEnd's home page, with 3D doughnuts, cakes and buns floating around the headline](docs/home.png)

![DayEnd's deals page, with six sample bakery items and their lower prices](docs/deals.png)

| Collecting an order | Running a bakery |
|---|---|
| ![A paid order with its pickup QR code](docs/pickup.png) | ![A bakery's page with an order to hand over and food on sale](docs/bakery.png) |

## What it does

**Customers** browse tonight's deals in a list or on a live map, filter by veg and price, reserve food for 10 minutes, pay, collect with a QR code, rate the food, and save favourite bakeries.

**Bakeries** list leftover food with a photo and pickup time, can let the price fall by itself through the evening, see paid orders, scan the customer's code to hand the food over, and see what they earned, when people order, what sells, and how much will probably be left over next.

**Admins** approve or suspend bakeries, send refunds, and see how much food was saved.

> Payments run in **demo mode**: no money moves. The code also has a Razorpay test-mode integration, which has not been run with real Razorpay keys.

## How it is built

```mermaid
flowchart LR
  B[Browser<br/>React + TypeScript] -->|login| S[Supabase Auth]
  B -->|photo upload| P[Supabase Storage]
  B -->|requests with a signed token| F[Flask API]
  F -->|checks the token's signature| S
  F --> D[(PostgreSQL)]
```

| Part | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Three.js, MapLibre |
| Backend | Flask, psycopg, NumPy |
| Database, login, photos | Supabase (PostgreSQL) |
| Tests | pytest, Vitest, GitHub Actions |

## Problems it solves

- **Two people want the last cake.** Checking and reducing the stock is one SQL `UPDATE`. A test sends 20 buyers at the same moment and exactly one succeeds.
- **Someone reserves and disappears.** Unpaid orders expire after 10 minutes and the food goes back on sale. Each customer can hold two unpaid orders at most.
- **The price drops while someone is paying.** Bakeries can let a price fall every 30 minutes. One SQL function works out the price whenever it is needed, so no background job can fail or run twice. Reserving copies the price into the order, so a customer pays what they reserved at.
- **Fake ratings.** Only someone who paid for and collected an order can rate it, once per order. Ratings use stars and fixed reasons instead of free text, so there are no comments to moderate. The average is always calculated from the ratings, never stored.
- **Sales after midnight.** The database stores times in UTC, where 12:30 am in India is still the day before. The sales page groups by the Indian date, and a test checks the minutes around midnight.
- **A browser claims "I paid".** The server believes only a valid HMAC signature. Repeated messages change nothing, and late payments are marked for a refund.
- **Someone changes an ID in the address.** Every query is limited to the logged-in person's own shop or orders, and roles come from the database, never from the browser.
- **A direct attack on the database.** Row Level Security is on for every table, with no public access. Only the Flask API can read or write.
- **A bakery edits its details during review.** Approval works only on the exact details the admin saw.
- **A public demo that strangers can use.** Each visitor gets a separate temporary account and a private bakery that nobody else can see. Demo accounts cannot order from real bakeries or upload pictures, and they are deleted after 3 days.
- **3D home page.** The food is built from code with Three.js, so no 3D model files are downloaded. The scene loads after the text, pauses when it is off screen, and uses fewer triangles on phones. People who ask for reduced motion, or whose browser has no WebGL, get a still version.
- **Privacy.** Distance is calculated in the browser, so a customer's location is never sent to our server. The map pictures come from OpenFreeMap, which can see which area is being viewed. Photos are redrawn before upload, which removes hidden GPS data.

## Predicting leftovers

Bakeries bake too much because they cannot tell how much will be left. After 28 evenings, DayEnd predicts it for each item.

The prediction is the average of three guesses: a **ridge regression** written with NumPy (`backend/app/forecast.py`), the same weekday last week, and the average of the last 7 evenings. The regression uses the weekday, recent sales and the item's usual level. Averaging was better than the regression alone for bakeries with only a few weeks of history.

**Tested on real sales.** DayEnd has no real history yet, so the method was tested on [21 months of sales from a French bakery](https://www.kaggle.com/datasets/matthieugimbert/french-bakery-daily-sales). The settings were tuned on 2021. These results are for January to September 2022, and each prediction uses only the days before it.

| Average error, in items | 20 items | 4 items, 9 weeks of history |
|---|---|---|
| **DayEnd** | **7.1** | **6.8** |
| Same day last week | 8.6 | 8.0 |
| Average of the last 7 days | 8.5 | 8.0 |

DayEnd's error is 15 to 17% smaller than repeating last week's number. For the small bakeries, the real number was inside the range shown 85% of the time.

What this does not prove: the data records what was sold, not what was left over, and it is one bakery in France. The first comparison of model types also looked at 2022; only the settings and the averaging were chosen on 2021 alone. The model does not know about holidays or weather. Each bakery sees the prediction's error on its own evenings, next to the error of last week's number.

To repeat the test, download the data and run `python ml/evaluate.py "Bakery sales.csv"`.

## Run it on Windows

You need Python 3.14, Node.js 24 and a free [Supabase](https://supabase.com) project.

1. Paste `database/001_schema.sql` into the Supabase SQL Editor and run it.
2. Run `setup.bat`. It installs everything and asks for your Supabase details, which stay on your computer.
3. Run `update.bat` to apply the newer database files.
4. Run `start.bat` and open http://localhost:5173.

## Run the tests

The backend tests **erase** the database they use, so they refuse any database whose name does not end in `_test`.

```
set TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/dayend_test
python -m pytest database/tests backend/tests

cd frontend
npm test
```

## Known limits

- Online payment is a demo.
- Email addresses are not confirmed yet, because that needs a separate email service.
- Bakeries that are very close together overlap on the map until you zoom in.
- The bakeries marked **Sample** are invented, so there is always something to try.

Built by [Mohit Raj](https://github.com/Mohitraj072) with the help of Claude, an AI assistant.
