import "./style.css";
import { createClient } from "@supabase/supabase-js";

const STORAGE_KEY = "fluxo.contas.v1";
const LEGACY_KEY = "movimentacoes";
const $ = (id) => document.getElementById(id);
const authScreen = $("authScreen");
const appShell = $("appShell");
const authForm = $("authForm");
const authEmailInput = $("authEmail");
const authPasswordInput = $("authPassword");
const authConfirmPasswordInput = $("authConfirmPassword");
const authConfirmPasswordField = $("authConfirmPasswordField");
const authMessage = $("authMessage");
const authConfigMessage = $("authConfigMessage");
const authSubmit = $("authSubmit");
const authModeToggle = $("authModeToggle");
const authReset = $("authReset");
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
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

function loadAccounts(userStorageKey) {
  try {
    const stored = localStorage.getItem(userStorageKey);
    if (stored !== null) {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) throw new Error("O formato dos dados salvos é inválido.");
      return parsed.filter(isValidAccount);
    }

    const existing = localStorage.getItem(STORAGE_KEY);
    const legacy = existing === null ? localStorage.getItem(LEGACY_KEY) : existing;
    if (legacy === null) return [];
    const oldEntries = JSON.parse(legacy);
    if (!Array.isArray(oldEntries)) throw new Error("O formato dos lançamentos salvos é inválido.");
    const migrated = existing !== null
      ? oldEntries.filter(isValidAccount)
      : oldEntries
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
    localStorage.setItem(userStorageKey, JSON.stringify(migrated));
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

let accounts = [];
let userStorageKey = null;

function saveAccounts() {
  try {
    if (!userStorageKey) throw new Error("Não há usuário autenticado para salvar as contas.");
    localStorage.setItem(userStorageKey, JSON.stringify(accounts));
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

let authMode = "signin";

function showAuthMessage(message, isError = false) {
  authMessage.textContent = message;
  authMessage.classList.toggle("error", isError);
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === "signup";
  const isRecovery = mode === "recovery";
  $("authTitle").textContent = isRecovery
    ? "Escolha uma nova senha"
    : isSignup ? "Crie sua conta" : "Boas-vindas de volta";
  $("authDescription").textContent = isRecovery
    ? "Defina uma nova senha para acessar seu espaço."
    : isSignup ? "Cadastre seu e-mail para começar a organizar suas finanças."
      : "Entre para acessar seu espaço financeiro.";
  authSubmit.textContent = isRecovery ? "Salvar nova senha" : isSignup ? "Criar conta" : "Entrar";
  authModeToggle.hidden = isRecovery;
  authReset.hidden = isSignup || isRecovery;
  $("authSwitchText").hidden = isRecovery;
  authConfirmPasswordField.hidden = !isRecovery;
  authConfirmPasswordInput.required = isRecovery;
  authPasswordInput.autocomplete = isSignup || isRecovery ? "new-password" : "current-password";
  if (!isRecovery) authConfirmPasswordInput.value = "";
  showAuthMessage("");
}

function setAuthenticatedUser(user) {
  if (!user) {
    accounts = [];
    userStorageKey = null;
    appShell.hidden = true;
    authScreen.hidden = false;
    setAuthMode("signin");
    return;
  }
  userStorageKey = `${STORAGE_KEY}:${user.id}`;
  accounts = loadAccounts(userStorageKey);
  $("profileName").textContent = user.email || "Meu espaço";
  appShell.hidden = false;
  authScreen.hidden = true;
  render();
}

async function submitAuthForm(event) {
  event.preventDefault();
  if (!supabase) return;

  authSubmit.disabled = true;
  showAuthMessage("");
  try {
    const email = authEmailInput.value.trim();
    const password = authPasswordInput.value;
    if (authMode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.session) {
        showAuthMessage("Conta criada. Confira seu e-mail para confirmar o cadastro.");
      }
    } else if (authMode === "recovery") {
      if (password !== authConfirmPasswordInput.value) {
        showAuthMessage("As senhas não coincidem.", true);
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      authPasswordInput.value = "";
      setAuthMode("signin");
      showAuthMessage("Senha atualizada. Entre com sua nova senha.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (error) {
    console.error("Não foi possível concluir a autenticação.", error);
    showAuthMessage(error.message || "Não foi possível concluir. Tente novamente.", true);
  } finally {
    authSubmit.disabled = false;
  }
}

async function requestPasswordReset() {
  if (!supabase) return;
  const email = authEmailInput.value.trim();
  if (!email) {
    showAuthMessage("Informe seu e-mail para receber o link de redefinição.", true);
    authEmailInput.focus();
    return;
  }
  authReset.disabled = true;
  showAuthMessage("");
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) throw error;
    showAuthMessage("Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.");
  } catch (error) {
    console.error("Não foi possível solicitar a redefinição de senha.", error);
    showAuthMessage(error.message || "Não foi possível enviar o link. Tente novamente.", true);
  } finally {
    authReset.disabled = false;
  }
}

async function signOut() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Não foi possível sair da conta.", error);
    showMessage("Não foi possível encerrar a sessão. Tente novamente.", true);
  }
}

authForm.addEventListener("submit", submitAuthForm);
authModeToggle.addEventListener("click", () => {
  setAuthMode(authMode === "signup" ? "signin" : "signup");
});
authReset.addEventListener("click", requestPasswordReset);
$("signOutButton").addEventListener("click", signOut);
$("mobileSignOutButton").addEventListener("click", signOut);

if (!supabase) {
  authScreen.hidden = false;
  authConfigMessage.hidden = false;
  authConfigMessage.textContent = "Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local para ativar o login.";
  [authEmailInput, authPasswordInput, authConfirmPasswordInput, authSubmit, authModeToggle, authReset]
    .forEach((element) => { element.disabled = true; });
  authModeToggle.hidden = true;
  authReset.hidden = true;
} else {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY" && session) {
      appShell.hidden = true;
      authScreen.hidden = false;
      setAuthMode("recovery");
      return;
    }
    setAuthenticatedUser(session?.user || null);
  });
}
