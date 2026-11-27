import "./style.css";

const STORAGE_KEY = "fluxo.contas.v1";
const LEGACY_KEY = "movimentacoes";
const $ = (id) => document.getElementById(id);
const form = $("formConta");
const descriptionInput = $("descricao");
const amountInput = $("valor");
const typeInput = $("tipo");
const natureInput = $("natureza");
const frequencyInput = $("frequencia");
const dateInput = $("data");
const filterInput = $("filtro");
const formMessage = $("formMessage");
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function localDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const today = localDate(new Date());

function loadAccounts() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) throw new Error("O formato dos dados salvos é inválido.");
      return parsed.filter(isValidAccount);
    }

    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy === null) return [];
    const oldEntries = JSON.parse(legacy);
    if (!Array.isArray(oldEntries)) throw new Error("O formato dos lançamentos antigos é inválido.");
    const migrated = oldEntries
      .filter((entry) => entry && typeof entry.descricao === "string" && Number(entry.valor) > 0)
      .map((entry, index) => ({
        id: String(entry.id || `migrado-${index}-${Date.now()}`),
        descricao: entry.descricao.trim(),
        valor: Number(entry.valor),
        tipo: entry.tipo === "receita" ? "receita" : "despesa",
        natureza: "variavel",
        frequencia: null,
        data: today,
      }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  } catch (error) {
    console.error("Não foi possível carregar as contas salvas.", error);
    showMessage("Não foi possível ler os dados salvos neste dispositivo.", true);
    return [];
  }
}

function isValidAccount(account) {
  return account && typeof account.id === "string" &&
    typeof account.descricao === "string" && Number.isFinite(Number(account.valor)) &&
    Number(account.valor) > 0 && ["receita", "despesa"].includes(account.tipo) &&
    ["recorrente", "variavel"].includes(account.natureza) &&
    (account.natureza !== "recorrente" || ["mensal", "anual"].includes(account.frequencia)) &&
    isDateKey(account.data);
}

function isDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && localDate(date) === value;
}

let accounts = loadAccounts();

function saveAccounts() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
    $("saveStatus").textContent = "Alterações salvas automaticamente";
    return true;
  } catch (error) {
    console.error("Não foi possível salvar as contas.", error);
    $("saveStatus").textContent = "Erro ao salvar neste dispositivo";
    showMessage("Não foi possível salvar. Verifique o espaço disponível no navegador.", true);
    return false;
  }
}

function showMessage(message, isError) {
  formMessage.textContent = message;
  formMessage.classList.toggle("error", isError);
  if (message) window.setTimeout(() => {
    if (formMessage.textContent === message) formMessage.textContent = "";
  }, 4500);
}

function dateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(date) {
  return new Intl.DateTimeFormat("pt-BR", { month: "short" })
    .format(date).replace(".", "");
}

function dateLabel(key, options) {
  return new Intl.DateTimeFormat("pt-BR", options || { day: "2-digit", month: "short" })
    .format(dateFromKey(key)).replace(".", "");
}

function nextScheduledDate(account) {
  if (account.natureza !== "recorrente") return account.data;
  const todayDate = dateFromKey(today);
  const accountYear = dateFromKey(account.data).getFullYear();
  const end = localDate(new Date(Math.max(todayDate.getFullYear() + 3, accountYear + 1), 11, 31));
  return scheduledOccurrences(account, today, end)[0] || account.data;
}

function monthlyDate(year, month, day) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();
  return new Date(firstDay.getFullYear(), firstDay.getMonth(), Math.min(day, lastDay));
}

function scheduledOccurrences(account, startKey, endKey) {
  const end = dateFromKey(endKey);
  let occurrence = dateFromKey(account.data);
  const occurrences = [];
  if (occurrence > end) return occurrences;
  if (account.natureza !== "recorrente") {
    return account.data >= startKey && account.data <= endKey ? [account.data] : [];
  }

  const start = dateFromKey(startKey);
  if (account.frequencia === "anual") {
    const originalMonth = occurrence.getMonth();
    const originalDay = occurrence.getDate();
    while (occurrence < start) {
      occurrence = monthlyDate(occurrence.getFullYear() + 1, originalMonth, originalDay);
    }
    while (occurrence <= end) {
      occurrences.push(localDate(occurrence));
      occurrence = monthlyDate(occurrence.getFullYear() + 1, originalMonth, originalDay);
    }
    return occurrences;
  }

  const originalDay = occurrence.getDate();
  let year = Math.max(occurrence.getFullYear(), start.getFullYear());
  let month = occurrence.getFullYear() < start.getFullYear() ? start.getMonth() : occurrence.getMonth();
  if (occurrence.getFullYear() === start.getFullYear() && month < start.getMonth()) {
    month = start.getMonth();
  }
  occurrence = monthlyDate(year, month, originalDay);
  while (occurrence < start) {
    month += 1;
    occurrence = monthlyDate(year, month, originalDay);
  }
  while (occurrence <= end) {
    occurrences.push(localDate(occurrence));
    month += 1;
    occurrence = monthlyDate(year, month, originalDay);
  }
  return occurrences;
}

function buildForecast() {
  const todayDate = dateFromKey(today);
  const start = `${monthKey(todayDate)}-01`;
  const months = [];
  for (let offset = 0; offset < 6; offset += 1) {
    const date = new Date(todayDate.getFullYear(), todayDate.getMonth() + offset, 1);
    months.push({ key: monthKey(date), date, income: 0, expense: 0, entries: [] });
  }
  const end = localDate(new Date(todayDate.getFullYear(), todayDate.getMonth() + 6, 0));
  accounts.forEach((account) => {
    scheduledOccurrences(account, start, end).forEach((date) => {
      const month = months.find((item) => item.key === date.slice(0, 7));
      if (!month) return;
      const amount = Number(account.valor);
      if (account.tipo === "receita") month.income += amount;
      else month.expense += amount;
      month.entries.push({ ...account, occurrenceDate: date });
    });
  });
  return months;
}

function renderSummary(months) {
  const income = months[0].income;
  const expense = months[0].expense;
  $("receitas").textContent = money.format(income);
  $("gastos").textContent = money.format(expense);
  $("saldo").textContent = money.format(income - expense);
  $("saldo").classList.toggle("negative-balance", income - expense < 0);
  $("totalContas").textContent = String(accounts.length);
}

function renderForecast(months) {
  const maxAmount = Math.max(1, ...months.flatMap((month) => [month.income, month.expense]));
  const chart = $("forecastChart");
  chart.replaceChildren();
  chart.setAttribute("aria-label", months.map((month) =>
    `${monthLabel(month.date)}: receitas ${money.format(month.income)}, despesas ${money.format(month.expense)}`
  ).join(". "));

  months.forEach((month) => {
    const column = document.createElement("div");
    column.className = "forecast-month";
    const bars = document.createElement("div");
    bars.className = "forecast-bars";
    [["income-bar", month.income], ["expense-bar", month.expense]].forEach(([className, amount]) => {
      const bar = document.createElement("span");
      bar.className = `forecast-bar ${className}`;
      bar.style.height = `${Math.max(amount > 0 ? 5 : 3, (amount / maxAmount) * 90)}px`;
      bar.title = money.format(amount);
      bars.append(bar);
    });
    const label = document.createElement("small");
    label.textContent = monthLabel(month.date);
    column.append(bars, label);
    chart.append(column);
  });

  const total = months.reduce((sum, month) => sum + month.income - month.expense, 0);
  $("saldoProjetado").textContent = money.format(total);
  $("saldoProjetado").classList.toggle("negative-balance", total < 0);
  const upcoming = months.flatMap((month) => month.entries)
    .filter((entry) => entry.occurrenceDate >= today)
    .sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate))
    .slice(0, 5);
  const list = $("listaProximas");
  list.replaceChildren();
  $("upcomingCount").textContent = `${upcoming.length} ${upcoming.length === 1 ? "conta" : "contas"}`;
  if (upcoming.length === 0) {
    const empty = document.createElement("li");
    empty.className = "upcoming-empty";
    empty.textContent = "Nenhum vencimento previsto nos próximos meses.";
    list.append(empty);
    return;
  }
  upcoming.forEach((entry) => {
    const item = document.createElement("li");
    item.className = "upcoming-item";
    const mark = document.createElement("span");
    mark.className = `upcoming-mark${entry.tipo === "receita" ? " income" : ""}`;
    const detail = document.createElement("span");
    detail.className = "upcoming-detail";
    const name = document.createElement("strong");
    name.textContent = entry.descricao;
    const date = document.createElement("small");
    date.textContent = `${dateLabel(entry.occurrenceDate)}${entry.natureza === "recorrente" ? " · recorrente" : ""}`;
    detail.append(name, date);
    const amount = document.createElement("strong");
    amount.className = `upcoming-amount ${entry.tipo === "receita" ? "income" : "expense"}`;
    amount.textContent = `${entry.tipo === "receita" ? "+" : "−"} ${money.format(entry.valor)}`;
    item.append(mark, detail, amount);
    list.append(item);
  });
}

function renderAccounts() {
  const tbody = $("listaContas");
  tbody.replaceChildren();
  const filter = filterInput.value;
  const filtered = accounts
    .filter((account) => filter === "todas" || account.tipo === filter || account.natureza === filter)
    .sort((a, b) => a.data.localeCompare(b.data));
  $("emptyState").classList.toggle("visible", filtered.length === 0);

  filtered.forEach((account) => {
    const row = document.createElement("tr");
    const accountCell = document.createElement("td");
    const accountName = document.createElement("div");
    accountName.className = "account-name";
    const mark = document.createElement("span");
    mark.className = "account-mark";
    mark.textContent = account.tipo === "receita" ? "↙" : "↗";
    const details = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = account.descricao;
    const subline = document.createElement("small");
    subline.textContent = account.tipo === "receita" ? "Entrada" : "Saída";
    details.append(name, subline);
    accountName.append(mark, details);
    accountCell.append(accountName);

    const typeCell = document.createElement("td");
    const type = document.createElement("span");
    type.className = `type-badge ${account.tipo === "receita" ? "income" : "expense"}`;
    type.textContent = account.tipo === "receita" ? "Receita" : "Despesa";
    typeCell.append(type);

    const natureCell = document.createElement("td");
    const nature = document.createElement("span");
    nature.className = "nature-badge";
    nature.textContent = account.natureza === "recorrente"
      ? `Recorrente · ${account.frequencia === "anual" ? "anual" : "mensal"}`
      : "Variável";
    natureCell.append(nature);

    const dateCell = document.createElement("td");
    dateCell.textContent = dateLabel(nextScheduledDate(account), { day: "2-digit", month: "short", year: "numeric" });
    const amountCell = document.createElement("td");
    amountCell.className = "amount-cell";
    amountCell.textContent = money.format(account.valor);
    const actionCell = document.createElement("td");
    const removeButton = document.createElement("button");
    removeButton.className = "delete-button";
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `Excluir ${account.descricao}`);
    removeButton.addEventListener("click", () => removeAccount(account.id));
    actionCell.append(removeButton);
    row.append(accountCell, typeCell, natureCell, dateCell, amountCell, actionCell);
    tbody.append(row);
  });
}

function render() {
  const months = buildForecast();
  renderSummary(months);
  renderForecast(months);
  renderAccounts();
}

function removeAccount(id) {
  accounts = accounts.filter((account) => account.id !== id);
  if (saveAccounts()) showMessage("Conta removida e alterações salvas.", false);
  render();
}

natureInput.addEventListener("change", () => {
  $("frequenciaField").classList.toggle("hidden", natureInput.value !== "recorrente");
});
filterInput.addEventListener("change", renderAccounts);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(amountInput.value);
  if (!descriptionInput.value.trim() || !Number.isFinite(amount) || amount <= 0 || !dateInput.value) {
    showMessage("Preencha a descrição, um valor válido e a data de vencimento.", true);
    return;
  }
  accounts.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    descricao: descriptionInput.value.trim(),
    valor: amount,
    tipo: typeInput.value,
    natureza: natureInput.value,
    frequencia: natureInput.value === "recorrente" ? frequencyInput.value : null,
    data: dateInput.value,
  });
  if (saveAccounts()) showMessage("Conta salva automaticamente.", false);
  form.reset();
  dateInput.value = today;
  $("frequenciaField").classList.add("hidden");
  render();
});

$("todayLabel").textContent = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long", day: "numeric", month: "long",
}).format(new Date());
dateInput.value = today;
render();
