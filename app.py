from flask import Flask, render_template, request, jsonify, Response
import sqlite3
import csv
import io
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False
DATABASE = "expenses.db"

CATEGORIES = ["Food", "Travel", "Shopping", "Bills", "Education", "Health", "Entertainment", "Other"]


def get_db():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    with get_db() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS expenses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                description TEXT NOT NULL,
                amount REAL NOT NULL CHECK(amount > 0),
                category TEXT NOT NULL,
                expense_date TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)


def expense_to_dict(row):
    return {
        "id": row["id"],
        "description": row["description"],
        "amount": row["amount"],
        "category": row["category"],
        "expense_date": row["expense_date"]
    }


def validate_expense(data):
    if not isinstance(data, dict):
        return None, "Invalid request data."

    description = str(data.get("description", "")).strip()
    category = str(data.get("category", "")).strip()
    raw_amount = str(data.get("amount", "")).strip()
    raw_date = str(data.get("expense_date", "")).strip()

    if not description:
        return None, "Please enter an expense description."
    if len(description) > 80:
        return None, "Description must be 80 characters or fewer."
    if category not in CATEGORIES:
        return None, "Please select a valid category."

    try:
        amount = Decimal(raw_amount)
        if not amount.is_finite() or amount <= 0 or amount > Decimal("100000000"):
            return None, "Amount must be greater than 0 and no more than 100,000,000."
        amount = round(float(amount), 2)
    except (InvalidOperation, ValueError):
        return None, "Please enter a valid amount."

    try:
        parsed_date = datetime.strptime(raw_date, "%Y-%m-%d").date()
        if parsed_date > date.today():
            return None, "Expense date cannot be in the future."
    except ValueError:
        return None, "Please select a valid expense date."

    return {
        "description": description,
        "amount": amount,
        "category": category,
        "expense_date": parsed_date.isoformat()
    }, None


@app.route("/")
def index():
    return render_template("index.html", categories=CATEGORIES)


@app.get("/api/expenses")
def get_expenses():
    month = request.args.get("month", "").strip()
    year = request.args.get("year", "").strip()

    query = "SELECT * FROM expenses"
    conditions, params = [], []

    if month:
        try:
            month_num = int(month)
            if month_num < 1 or month_num > 12:
                raise ValueError
            conditions.append("strftime('%m', expense_date) = ?")
            params.append(f"{month_num:02d}")
        except ValueError:
            return jsonify({"error": "Invalid month."}), 400

    if year:
        try:
            year_num = int(year)
            if year_num < 2000 or year_num > 2100:
                raise ValueError
            conditions.append("strftime('%Y', expense_date) = ?")
            params.append(str(year_num))
        except ValueError:
            return jsonify({"error": "Invalid year."}), 400

    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY expense_date DESC, id DESC"

    with get_db() as db:
        rows = db.execute(query, params).fetchall()

    return jsonify({"expenses": [expense_to_dict(row) for row in rows]})


@app.get("/api/summary")
def get_summary():
    today = date.today()
    month_start = today.replace(day=1).isoformat()

    with get_db() as db:
        total = db.execute("SELECT COALESCE(SUM(amount), 0) FROM expenses").fetchone()[0]
        today_total = db.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE expense_date = ?",
            (today.isoformat(),)
        ).fetchone()[0]
        month_total = db.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE expense_date >= ? AND expense_date <= ?",
            (month_start, today.isoformat())
        ).fetchone()[0]
        count = db.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
        category_rows = db.execute("""
            SELECT category, SUM(amount) AS total
            FROM expenses
            WHERE strftime('%Y-%m', expense_date) = ?
            GROUP BY category ORDER BY total DESC
        """, (today.strftime("%Y-%m"),)).fetchall()

    return jsonify({
        "total": round(total, 2),
        "today": round(today_total, 2),
        "month": round(month_total, 2),
        "count": count,
        "categories": [{"category": row["category"], "total": round(row["total"], 2)}
                       for row in category_rows]
    })


@app.post("/api/expenses")
def add_expense():
    expense, error = validate_expense(request.get_json(silent=True))
    if error:
        return jsonify({"error": error}), 400

    with get_db() as db:
        cursor = db.execute("""
            INSERT INTO expenses (description, amount, category, expense_date)
            VALUES (?, ?, ?, ?)
        """, (expense["description"], expense["amount"], expense["category"], expense["expense_date"]))
        expense["id"] = cursor.lastrowid

    return jsonify({"message": "Expense added successfully.", "expense": expense}), 201


@app.put("/api/expenses/<int:expense_id>")
def update_expense(expense_id):
    expense, error = validate_expense(request.get_json(silent=True))
    if error:
        return jsonify({"error": error}), 400

    with get_db() as db:
        cursor = db.execute("""
            UPDATE expenses
            SET description = ?, amount = ?, category = ?, expense_date = ?
            WHERE id = ?
        """, (expense["description"], expense["amount"], expense["category"],
              expense["expense_date"], expense_id))
        if cursor.rowcount == 0:
            return jsonify({"error": "Expense not found."}), 404

    expense["id"] = expense_id
    return jsonify({"message": "Expense updated successfully.", "expense": expense})


@app.delete("/api/expenses/<int:expense_id>")
def delete_expense(expense_id):
    with get_db() as db:
        cursor = db.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
        if cursor.rowcount == 0:
            return jsonify({"error": "Expense not found."}), 404
    return jsonify({"message": "Expense deleted successfully."})


@app.get("/api/export")
def export_csv():
    month = request.args.get("month", "").strip()
    year = request.args.get("year", "").strip()
    query = "SELECT description, amount, category, expense_date FROM expenses"
    conditions, params = [], []

    if month:
        try:
            month_num = int(month)
            if not 1 <= month_num <= 12:
                raise ValueError
            conditions.append("strftime('%m', expense_date) = ?")
            params.append(f"{month_num:02d}")
        except ValueError:
            return jsonify({"error": "Invalid month."}), 400

    if year:
        try:
            year_num = int(year)
            if not 2000 <= year_num <= 2100:
                raise ValueError
            conditions.append("strftime('%Y', expense_date) = ?")
            params.append(str(year_num))
        except ValueError:
            return jsonify({"error": "Invalid year."}), 400

    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY expense_date DESC"

    with get_db() as db:
        rows = db.execute(query, params).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Description", "Amount (INR)", "Category", "Date"])
    for row in rows:
        writer.writerow([row["description"], f'{row["amount"]:.2f}', row["category"], row["expense_date"]])

    filename = f"expenses_{year or 'all'}_{month or 'all'}.csv"
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


init_db()

if __name__ == "__main__":
    app.run(debug=True)
