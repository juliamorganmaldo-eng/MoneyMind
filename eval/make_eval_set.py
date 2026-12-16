"""One-off generator for eval_set.csv (synthetic data only). Kept for reproducibility.
Labels in correct_category are a DRAFT -- Julia must review every row."""
import csv
FD, SH = "Food and Drink", "Shops"
# (description, amount, plaid_category, draft_label, tricky?)
rows = [
# --- Eating Out (straightforward)
("SQ *BLUE BOTTLE 0234 SF CA", 6.75, f"{FD}|Restaurants|Coffee Shop", "Eating Out"),
("TST* TACO BELL #1234", 11.42, f"{FD}|Restaurants|Fast Food", "Eating Out"),
("STARBUCKS STORE 09812", 5.95, f"{FD}|Restaurants|Coffee Shop", "Eating Out"),
("CHIPOTLE 2291 OAKLAND CA", 13.10, f"{FD}|Restaurants", "Eating Out"),
("MCDONALD'S F31245", 8.49, f"{FD}|Restaurants|Fast Food", "Eating Out"),
("TST* NOPALITO SF", 42.80, f"{FD}|Restaurants", "Eating Out"),
("SQ *PHILZ COFFEE", 7.25, f"{FD}|Restaurants|Coffee Shop", "Eating Out"),
("IN-N-OUT BURGER #112", 12.30, f"{FD}|Restaurants|Fast Food", "Eating Out"),
("THE BOILING CRAB SAN JOSE", 64.00, f"{FD}|Restaurants|Seafood", "Eating Out"),
("PANDA EXPRESS #2034", 10.88, f"{FD}|Restaurants|Fast Food", "Eating Out"),
("TOAST *ROSIE'S BAR", 28.50, f"{FD}|Bar", "Eating Out"),
("SWEETGREEN SOMA", 15.45, f"{FD}|Restaurants", "Eating Out"),
("DUNKIN #348221", 4.19, f"{FD}|Restaurants|Coffee Shop", "Eating Out"),
# --- Eating Out (tricky)
("UBER *EATS PENDING", 31.20, "Travel|Car Service|Ride Share", "Eating Out"),
("DOORDASH*THAI HOUSE", 38.75, "Service|Food and Beverage", "Eating Out"),
("DD *DOORDASH WINGSTOP", 27.10, "", "Eating Out"),
("GRUBHUB*PIZZAPALACE", 24.60, "Service", "Eating Out"),
("POSTMATES ORDER 88213", 19.99, "Service|Delivery", "Eating Out"),
("AMC THEATRES CONCESSION", 14.00, "Recreation|Arts and Entertainment|Movie Theatres", "Eating Out"),
("SQ *CAMPUS FOOD TRUCK", 9.50, "", "Eating Out"),
# --- Gas (straightforward)
("SHELL OIL 57444", 48.20, "Travel|Gas Stations", "Gas"),
("CHEVRON 0091234", 55.10, "Travel|Gas Stations", "Gas"),
("ARCO #82211 AMPM", 41.33, "Travel|Gas Stations", "Gas"),
("76 - FUEL 2234", 60.02, "Travel|Gas Stations", "Gas"),
("EXXONMOBIL 9921", 38.75, "Travel|Gas Stations", "Gas"),
("VALERO 4412", 44.10, "Shops|Gas Stations", "Gas"),
("BP#9845521", 52.40, "Service|Gas Stations", "Gas"),
("SPEEDWAY 03321", 35.00, "Travel|Gas Stations", "Gas"),
("SINCLAIR 2211", 29.87, "Travel|Gas Stations", "Gas"),
("CIRCLE K 2290 FUEL", 47.60, "Travel|Gas Stations", "Gas"),
("MARATHON PETRO 1123", 39.95, "Travel|Gas Stations", "Gas"),
("QUIKTRIP #774 PUMP", 42.00, "Travel|Gas Stations", "Gas"),
# --- Gas (tricky)
("COSTCO GAS #0144", 58.30, "Shops|Warehouses and Wholesale Stores", "Gas"),
("SAFEWAY FUEL 1555", 46.10, "Shops|Supermarkets and Groceries", "Gas"),
("SHELL OIL 57444 SNACKS", 6.48, "Travel|Gas Stations", "Eating Out"),
("7-ELEVEN 33821", 9.12, "Shops|Convenience Stores", "Eating Out"),
("CHEVRON 0091234 C-STORE", 4.25, "Travel|Gas Stations", "Eating Out"),
("ARCO 82211", 50.00, "", "Gas"),
("SAMS CLUB FUEL 6612", 51.70, "Shops|Warehouses and Wholesale Stores", "Gas"),
# --- Groceries (straightforward)
("SAFEWAY #1234", 87.45, "Shops|Supermarkets and Groceries", "Groceries"),
("TRADER JOE'S #123", 64.20, f"{FD}|Groceries", "Groceries"),
("WHOLEFDS MKT 10234", 102.33, "Shops|Supermarkets and Groceries", "Groceries"),
("KROGER #0442", 76.10, "Shops|Supermarkets and Groceries", "Groceries"),
("LUCKY #771", 45.80, f"{FD}|Supermarkets", "Groceries"),
("SPROUTS FARMERS MKT", 58.25, "Shops|Supermarkets and Groceries", "Groceries"),
("ALDI 77123", 39.40, "Shops|Supermarkets and Groceries", "Groceries"),
("H MART SAN JOSE", 71.90, "Shops|Food and Beverage Store", "Groceries"),
("99 RANCH MARKET #23", 54.60, "Shops|Supermarkets and Groceries", "Groceries"),
("GROCERY OUTLET 223", 33.15, "Shops|Supermarkets and Groceries", "Groceries"),
("PUBLIX #1123", 92.05, "Shops|Supermarkets and Groceries", "Groceries"),
("FOOD 4 LESS #551", 48.70, f"{FD}|Groceries", "Groceries"),
# --- Groceries (tricky)
("TARGET 00012345", 63.40, "Shops|Department Stores", "Groceries"),
("COSTCO WHSE #0144", 182.90, "Shops|Warehouses and Wholesale Stores", "Groceries"),
("WAL-MART #2231", 74.20, "Shops|Supermarkets and Groceries", "Groceries"),
("INSTACART*SAFEWAY", 96.30, "Service", "Groceries"),
("AMAZON FRESH*2R4T1", 55.00, "Shops|Digital Purchase", "Groceries"),
("SQ *FARMERS MKT STAND", 18.00, "", "Groceries"),
("WALGREENS #3321", 12.49, "Shops|Pharmacies", "Shopping"),
("CVS/PHARMACY #09211", 22.15, "Shops|Pharmacies", "Shopping"),
("SAMS CLUB #6612", 140.25, "Shops|Warehouses and Wholesale Stores", "Groceries"),
("TARGET T-2231 DUBLIN", 41.10, "Shops|Supermarkets and Groceries", "Shopping"),
# --- Shopping (straightforward)
("AMZN Mktp US*2K4", 29.99, "Shops|Digital Purchase", "Shopping"),
("AMAZON.COM*MK12L", 45.60, "Shops|Digital Purchase", "Shopping"),
("BEST BUY 00012", 129.99, "Shops|Computers and Electronics", "Shopping"),
("UNIQLO SF", 59.80, "Shops|Clothing and Accessories", "Shopping"),
("H&M 0221", 34.97, "Shops|Clothing and Accessories", "Shopping"),
("IKEA EAST PALO ALTO", 210.45, "Shops|Furniture and Home Decor", "Shopping"),
("HOME DEPOT #1882", 66.12, "Shops|Hardware Store", "Shopping"),
("NIKE.COM", 110.00, "Shops|Sporting Goods", "Shopping"),
("ETSY.COM*SELLER", 23.50, "Shops", "Shopping"),
("SEPHORA 0412", 48.00, "Shops|Beauty Products", "Shopping"),
("TJ MAXX #331", 27.99, "Shops|Department Stores", "Shopping"),
("APPLE.COM/BILL STORE", 99.00, "Shops|Computers and Electronics", "Shopping"),
# --- Shopping (tricky)
("PAYPAL *EBAY SELLER", 37.25, "Transfer|Third Party|PayPal", "Shopping"),
("SHOP PAY*ALLBIRDS", 98.00, "", "Shopping"),
("AFTERPAY*ZARA", 42.50, "Transfer|Credit", "Shopping"),
("KLARNA*NORDSTROM", 75.00, "Service|Financial", "Shopping"),
("BARNES&NOBLE CAMPUS", 64.30, "Shops|Bookstores", "Shopping"),
# --- Other (straightforward-ish; rules may mislabel)
("NETFLIX.COM", 15.49, "Service|Subscription", "Other"),
("SPOTIFY USA", 11.99, "Service|Subscription", "Other"),
("VENMO PAYMENT 1023", 25.00, "Transfer|Third Party|Venmo", "Other"),
("ZELLE TO J SMITH", 400.00, "Transfer|Debit", "Other"),
("PG&E WEB ONLINE", 88.40, "Service|Utilities|Gas", "Other"),
("COMCAST XFINITY", 79.99, "Service|Cable", "Other"),
("24 HOUR FITNESS", 39.99, "Recreation|Gyms and Fitness Centers", "Other"),
("UNITED AIRLINES 0162", 289.40, "Travel|Airlines and Aviation Services", "Other"),
("UBER *TRIP HELP.UBER", 18.60, "Travel|Car Service|Ride Share", "Other"),
("LYFT *RIDE SUN 8PM", 14.20, "Travel|Car Service|Ride Share", "Other"),
("PARKMOBILE 33", 6.00, "Travel|Parking", "Other"),
("CLIPPER BART", 20.00, "Travel|Public Transportation Services", "Other"),
("RENT PAYMENT APT 4B", 1650.00, "Payment|Rent", "Other"),
("STATE FARM INSURANCE", 120.50, "Service|Insurance", "Other"),
("STUDENT LOAN PMT", 210.00, "Payment|Loan", "Other"),
("CHECK 1042", 75.00, "", "Other"),
("ATM WITHDRAWAL 3321", 60.00, "Transfer|Withdrawal|ATM", "Other"),
("CVS MINUTECLINIC", 99.00, "Healthcare|Healthcare Services", "Other"),
("DMV RENEWAL ONLINE", 45.00, "Government Departments and Agencies", "Other"),
("CHEVRON CAR WASH", 15.00, "Service|Car Wash and Detail", "Other"),
("SHOPIFY*SUBSCRIPTION", 29.00, "Shops|Digital Purchase", "Other"),
("APPLE.COM/BILL ICLOUD", 2.99, "Shops|Digital Purchase", "Other"),
]
assert len(rows) == 100, len(rows)
with open("eval_set.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["id", "description", "amount", "plaid_category", "correct_category", "holdout", "notes"])
    for i, (d, a, p, c) in enumerate(rows, 1):
        # every 10th row in positions 3,6,9 -> holdout (30 rows), spread across categories
        split = "holdout" if i % 10 in (3, 6, 9) else "dev"
        w.writerow([f"t{i:03d}", d, f"{a:.2f}", p, c, split, ""])
print("wrote", len(rows))
