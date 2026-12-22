"use strict";

class EmployeeError extends Error {
  constructor(message, field = null) {
    super(message);
    this.name = "EmployeeError";
    this.field = field;
  }
}

function createEmployeeStore() {
  let employees = [];

  const RULES = {
    name: {
      label: "Name",
      pattern: /^(?=.*\p{L})[\p{L}\p{M} .'-]{2,50}$/u,
      hint: "Use 2 to 50 letters, spaces, . ' or -",
    },
    id: {
      label: "Employee ID",
      pattern: /^[A-Z0-9-]{3,10}$/,
      hint: "Use 3 to 10 letters, numbers or -",
    },
    role: {
      label: "Role",
      pattern: /^(?=.*\p{L})[\p{L}\p{M}\p{N} .,&/()'-]{2,50}$/u,
      hint: "Use 2 to 50 characters, including a letter",
    },
    department: {
      label: "Department",
      pattern: /\S/,
      hint: "Select a department",
    },
  };

  function clean(data) {
    const result = {};
    for (const field of Object.keys(RULES)) {
      result[field] = String(data[field] ?? "").trim();
    }
    result.id = result.id.toUpperCase();
    return result;
  }

  function validate(employee) {
    for (const [field, rule] of Object.entries(RULES)) {
      if (employee[field] === "") {
        throw new EmployeeError(`${rule.label} is required.`, field);
      }
      if (!rule.pattern.test(employee[field])) {
        throw new EmployeeError(`${rule.label}: ${rule.hint}.`, field);
      }
    }
  }

  function findIndex(id) {
    const index = employees.findIndex((employee) => employee.id === id);
    if (index === -1) {
      throw new EmployeeError(`No employee found with ID ${id}.`);
    }
    return index;
  }

  function ensureUniqueId(id, currentId = null) {
    if (id !== currentId && employees.some((employee) => employee.id === id)) {
      throw new EmployeeError(`Employee ID ${id} already exists.`, "id");
    }
  }

  return {
    getAll: () => employees.map((employee) => ({ ...employee })),

    getById: (id) => ({ ...employees[findIndex(id)] }),

    add(data) {
      const employee = clean(data);
      validate(employee);
      ensureUniqueId(employee.id);
      employees.push(employee);
      return { ...employee };
    },

    update(currentId, data) {
      const index = findIndex(currentId);
      const employee = clean(data);
      validate(employee);
      ensureUniqueId(employee.id, currentId);
      employees[index] = employee;
      return { ...employee };
    },

    remove(id) {
      const [removed] = employees.splice(findIndex(id), 1);
      return removed;
    },
  };
}

(function () {
  const store = createEmployeeStore();
  const FIELDS = ["name", "id", "role", "department"];

  const form = document.getElementById("employee-form");
  const formTitle = document.getElementById("form-title");
  const submitButton = document.getElementById("submit-button");
  const cancelButton = document.getElementById("cancel-button");
  const rows = document.getElementById("employee-rows");
  const count = document.getElementById("count");
  const message = document.getElementById("message");

  let editingId = null;

  function showMessage(text, type) {
    message.textContent = text;
    message.className = `message ${type}`;
  }

  function clearErrors() {
    for (const field of FIELDS) {
      document.getElementById(`${field}-error`).textContent = "";
      form.elements.namedItem(field).removeAttribute("aria-invalid");
    }
  }

  function showError(error) {
    if (!(error instanceof EmployeeError)) {
      console.error(error);
      showMessage("Something went wrong. Please try again.", "failure");
      return;
    }

    showMessage(error.message, "failure");
    if (error.field) {
      const input = form.elements.namedItem(error.field);
      document.getElementById(`${error.field}-error`).textContent = error.message;
      input.setAttribute("aria-invalid", "true");
      input.focus();
    }
  }

  function resetForm() {
    editingId = null;
    form.reset();
    clearErrors();
    formTitle.textContent = "Add employee";
    submitButton.textContent = "Add employee";
    cancelButton.hidden = true;
  }

  function createCell(text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    return cell;
  }

  function createButton(text, action, id, className = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.className = className;
    button.dataset.action = action;
    button.dataset.id = id;
    return button;
  }

  function createRow(employee) {
    const row = document.createElement("tr");
    row.append(...FIELDS.map((field) => createCell(employee[field])));

    const actions = document.createElement("td");
    actions.append(
      createButton("Edit", "edit", employee.id),
      createButton("Delete", "delete", employee.id, "danger")
    );
    row.append(actions);
    return row;
  }

  function render() {
    const employees = store.getAll();
    count.textContent = employees.length;

    if (employees.length === 0) {
      const cell = createCell("No employees added yet.");
      cell.colSpan = 5;
      cell.className = "empty";
      const row = document.createElement("tr");
      row.append(cell);
      rows.replaceChildren(row);
      return;
    }

    rows.replaceChildren(...employees.map(createRow));
  }

  function startEdit(id) {
    const employee = store.getById(id);
    resetForm();
    editingId = id;

    for (const field of FIELDS) {
      form.elements.namedItem(field).value = employee[field];
    }

    formTitle.textContent = `Edit employee ${id}`;
    submitButton.textContent = "Save changes";
    cancelButton.hidden = false;
    form.elements.namedItem("name").focus();
    showMessage("", "");
  }

  function deleteEmployee(id) {
    const { name } = store.getById(id);
    if (!window.confirm(`Delete ${name} (${id})?`)) return;

    store.remove(id);
    if (editingId === id) resetForm();
    render();
    showMessage(`${name} was deleted.`, "success");
  }

  function handleSubmit(event) {
    event.preventDefault();
    clearErrors();

    try {
      const data = Object.fromEntries(new FormData(form));
      const isEditing = editingId !== null;
      const saved = isEditing ? store.update(editingId, data) : store.add(data);

      resetForm();
      render();
      showMessage(`${saved.name} was ${isEditing ? "updated" : "added"}.`, "success");
    } catch (error) {
      showError(error);
    }
  }

  function handleTableClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const actions = { edit: startEdit, delete: deleteEmployee };

    try {
      actions[button.dataset.action](button.dataset.id);
    } catch (error) {
      showError(error);
      render();
    }
  }

  form.addEventListener("submit", handleSubmit);
  rows.addEventListener("click", handleTableClick);
  cancelButton.addEventListener("click", () => {
    resetForm();
    showMessage("", "");
  });

  render();
})();