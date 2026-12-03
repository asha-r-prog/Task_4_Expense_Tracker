const form = document.getElementById("expenseForm");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("expenseDate");
const formError = document.getElementById("formError");
const submitButton = document.getElementById("submitButton");
const cancelEditButton = document.getElementById("cancelEdit");
const formTitle = document.getElementById("formTitle");
const tableBody = document.getElementById("expenseTable");
const monthFilter = document.getElementById("filterMonth");
const yearFilter = document.getElementById("filterYear");
const toast = document.getElementById("toast");

let editingId = null;
let allExpenses = [];
let toastTimeout;

const today = new Date();
const localToday = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
].join("-");
dateInput.max = localToday;
dateInput.value = localToday;

function money(value) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency", currency: "INR", minimumFractionDigits: 2
    }).format(Number(value) || 0);
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove("show"), 2600);
}

async function api(url, options = {}) {
    const response = await fetch(url, {
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
        ...options
    });
    const contentType = response.headers.get("content-type") || "";
    const result = contentType.includes("application/json") ? await response.json() : null;
    if (!response.ok) throw new Error(result?.error || "Something went wrong. Please try again.");
    return result;
}

function selectedQuery() {
    const params = new URLSearchParams();
    if (monthFilter.value) params.set("month", monthFilter.value);
    if (yearFilter.value) params.set("year", yearFilter.value);
    return params.toString();
}

function validateForm() {
    const description = descriptionInput.value.trim();
    const amount = Number(amountInput.value);
    const category = categoryInput.value;
    const selectedDate = dateInput.value;

    if (!description) return "Please enter an expense description.";
    if (description.length > 80) return "Description must be 80 characters or fewer.";
    if (!amountInput.value.trim() || !Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
        return "Enter an amount greater than ₹0 and no more than ₹10 crore.";
    }
    if (!/^\d+(\.\d{1,2})?$/.test(amountInput.value.trim())) {
        return "Amount can have up to 2 decimal places.";
    }
    if (!category) return "Please select a category.";
    if (!selectedDate || Number.isNaN(Date.parse(`${selectedDate}T00:00:00`))) return "Please select a valid date.";
    if (selectedDate > localToday) return "Expense date cannot be in the future.";
    return "";
}

function clearFormError() {
    formError.textContent = "";
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormError();

    const validationMessage = validateForm();
    if (validationMessage) {
        formError.textContent = validationMessage;
        return;
    }

    const payload = {
        description: descriptionInput.value.trim(),
        amount: amountInput.value.trim(),
        category: categoryInput.value,
        expense_date: dateInput.value
    };

    submitButton.disabled = true;
    submitButton.textContent = editingId ? "Saving..." : "Adding...";
    try {
        const url = editingId ? `/api/expenses/${editingId}` : "/api/expenses";
        const method = editingId ? "PUT" : "POST";
        const result = await api(url, { method, body: JSON.stringify(payload) });
        showToast(result.message);
        resetForm();
        await refreshDashboard();
    } catch (error) {
        formError.textContent = error.message;
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = editingId ? "Save changes" : "＋ Add expense";
    }
});

function resetForm() {
    form.reset();
    dateInput.value = localToday;
    editingId = null;
    formTitle.textContent = "Add an expense";
    submitButton.textContent = "＋ Add expense";
    cancelEditButton.classList.add("hidden");
    clearFormError();
}

cancelEditButton.addEventListener("click", resetForm);

[descriptionInput, amountInput, categoryInput, dateInput].forEach((element) => {
    element.addEventListener("input", clearFormError);
    element.addEventListener("change", clearFormError);
});

function setupYearFilter() {
    const currentYear = today.getFullYear();
    for (let year = currentYear; year >= currentYear - 10; year--) {
        const option = document.createElement("option");
        option.value = String(year);
        option.textContent = String(year);
        if (year === currentYear) option.selected = true;
        yearFilter.appendChild(option);
    }
    monthFilter.value = String(today.getMonth() + 1).padStart(2, "0");
}

async function loadExpenses() {
    const result = await api(`/api/expenses?${selectedQuery()}`);
    allExpenses = result.expenses;
    renderExpenses(allExpenses);
    renderFilteredTotal(allExpenses);
    renderCategories(allExpenses);
}

function renderExpenses(expenses) {
    document.getElementById("recordCount").textContent = `${expenses.length} ${expenses.length === 1 ? "record" : "records"}`;
    if (!expenses.length) {
        tableBody.innerHTML = '<tr><td colspan="5" class="empty-state">No expenses found for this period.</td></tr>';
        return;
    }

    tableBody.innerHTML = "";
    expenses.forEach((expense) => {
        const row = document.createElement("tr");

        const descriptionCell = document.createElement("td");
        descriptionCell.textContent = expense.description;

        const categoryCell = document.createElement("td");
        const pill = document.createElement("span");
        pill.className = "category-pill";
        pill.textContent = expense.category;
        categoryCell.appendChild(pill);

        const dateCell = document.createElement("td");
        dateCell.textContent = new Date(`${expense.expense_date}T00:00:00`).toLocaleDateString("en-IN", {
            day: "2-digit", month: "short", year: "numeric"
        });

        const amountCell = document.createElement("td");
        amountCell.className = "amount-cell";
        amountCell.textContent = money(expense.amount);

        const actionCell = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "action-group";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "action-button";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => startEdit(expense.id));

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "action-button delete";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", () => deleteExpense(expense.id));

        actions.append(editButton, deleteButton);
        actionCell.appendChild(actions);
        row.append(descriptionCell, categoryCell, dateCell, amountCell, actionCell);
        tableBody.appendChild(row);
    });
}

function renderFilteredTotal(expenses) {
    const total = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
    document.getElementById("filteredTotal").textContent = money(total);
}

function renderCategories(expenses) {
    const container = document.getElementById("categoryBreakdown");
    const totals = {};
    expenses.forEach((item) => {
        totals[item.category] = (totals[item.category] || 0) + Number(item.amount);
    });
    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    container.innerHTML = "";

    if (!entries.length) {
        container.innerHTML = '<p class="empty-small">No category data for this period yet.</p>';
        return;
    }

    const max = entries[0][1] || 1;
    entries.forEach(([category, total]) => {
        const item = document.createElement("div");
        item.className = "category-item";
        const meta = document.createElement("div");
        meta.className = "category-meta";
        const name = document.createElement("span");
        name.textContent = category;
        const value = document.createElement("span");
        value.textContent = money(total);
        meta.append(name, value);

        const track = document.createElement("div");
        track.className = "progress-track";
        const fill = document.createElement("div");
        fill.className = "progress-fill";
        fill.style.width = `${Math.max(3, (total / max) * 100)}%`;
        track.appendChild(fill);
        item.append(meta, track);
        container.appendChild(item);
    });
}

async function loadSummary() {
    const summary = await api("/api/summary");
    document.getElementById("totalAmount").textContent = money(summary.total);
    document.getElementById("monthAmount").textContent = money(summary.month);
    document.getElementById("todayAmount").textContent = money(summary.today);
    document.getElementById("expenseCount").textContent = summary.count;
}

async function refreshDashboard() {
    await Promise.all([loadExpenses(), loadSummary()]);
}

function startEdit(id) {
    const expense = allExpenses.find((item) => item.id === id);
    if (!expense) {
        showToast("This expense is not in the current filtered list. Clear filters to edit it.");
        return;
    }
    editingId = id;
    descriptionInput.value = expense.description;
    amountInput.value = expense.amount;
    categoryInput.value = expense.category;
    dateInput.value = expense.expense_date;
    formTitle.textContent = "Edit expense";
    submitButton.textContent = "Save changes";
    cancelEditButton.classList.remove("hidden");
    clearFormError();
    document.getElementById("expenseForm").scrollIntoView({ behavior: "smooth", block: "center" });
    descriptionInput.focus();
}

async function deleteExpense(id) {
    if (!window.confirm("Are you sure you want to delete this expense? This action cannot be undone.")) return;
    try {
        const result = await api(`/api/expenses/${id}`, { method: "DELETE" });
        if (editingId === id) resetForm();
        showToast(result.message);
        await refreshDashboard();
    } catch (error) {
        showToast(error.message);
    }
}

monthFilter.addEventListener("change", async () => {
    try { await loadExpenses(); } catch (error) { showToast(error.message); }
});
yearFilter.addEventListener("change", async () => {
    try { await loadExpenses(); } catch (error) { showToast(error.message); }
});

document.getElementById("exportButton").addEventListener("click", () => {
    window.location.href = `/api/export?${selectedQuery()}`;
});

async function startApp() {
    setupYearFilter();
    try {
        await refreshDashboard();
    } catch (error) {
        showToast(error.message);
    }
}
startApp();
