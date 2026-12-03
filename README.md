# PennyWise – Expense Tracker System

A responsive full-stack expense tracker built with Python, Flask, SQLite, HTML, CSS and JavaScript.

## Features

- Add, edit and delete expense records
- Categorize expenses
- Store records permanently in SQLite
- View total, today's and current-month spending
- Filter records by month and year
- View category-wise spending breakdown
- Export filtered records to CSV
- Frontend and backend validation
- Responsive layout for desktop and mobile

## Project structure

```text
Expense_Tracker/
├── app.py
├── requirements.txt
├── README.md
├── expenses.db          # Created automatically
├── templates/
│   └── index.html
└── static/
    ├── style.css
    └── script.js
```

## Run locally

1. Install Python 3.10 or newer.
2. Open a terminal inside the project folder.
3. Create and activate a virtual environment (recommended):

   Windows:
   ```bash
   python -m venv venv
   venv\\Scripts\\activate
   ```

   macOS/Linux:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```

4. Install dependencies:

   ```bash
   pip install -r requirements.txt
   ```

5. Start the Flask application:

   ```bash
   python app.py
   ```

6. Open the address shown in the terminal (normally `http://127.0.0.1:5000`).

The SQLite database and its table are created automatically when the application starts.

## Validation and data handling

- Description is required and limited to 80 characters.
- Amount must be a positive number, up to 100,000,000, with at most two decimal places in the browser.
- Category must be one of the application's allowed categories.
- Expense date must be valid and cannot be in the future.
- SQL queries use parameterized values.
- Delete actions require confirmation.
- Expense records remain stored in `expenses.db` between application restarts.

## Notes

This is a local demonstration application. The Flask development server is intended for development, not production hosting. For a public deployment, use a production WSGI server and persistent storage.
