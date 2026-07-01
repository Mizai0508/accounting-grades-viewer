const unlock = document.querySelector("#unlock");
const unlockForm = document.querySelector("#unlockForm");
const unlockError = document.querySelector("#unlockError");
const passwordInput = document.querySelector("#password");
const viewer = document.querySelector("#viewer");
const results = document.querySelector("#results");
const search = document.querySelector("#search");
const count = document.querySelector("#count");
const template = document.querySelector("#studentTemplate");
let records = [];

unlockForm.addEventListener("submit", unlockViewer);
search.addEventListener("input", render);

async function unlockViewer(event) {
  event.preventDefault();
  unlockError.textContent = "正在解密……";
  try {
    const response = await fetch("batch_results.enc.json", {cache: "no-store"});
    if (!response.ok) throw new Error("加密评分数据载入失败");
    const payload = await response.json();
    const plaintext = await decryptPayload(payload, passwordInput.value);
    records = JSON.parse(plaintext);
    passwordInput.value = "";
    unlockError.textContent = "";
    unlock.hidden = true;
    viewer.hidden = false;
    render();
  } catch (error) {
    unlockError.textContent = "密码错误，或评分数据暂时无法载入。";
  }
}

async function decryptPayload(payload, password) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: fromBase64(payload.salt),
      iterations: payload.iterations,
    },
    material,
    {name: "AES-GCM", length: 256},
    false,
    ["decrypt"],
  );
  const plaintext = await crypto.subtle.decrypt(
    {name: "AES-GCM", iv: fromBase64(payload.iv), tagLength: 128},
    key,
    fromBase64(payload.data),
  );
  return new TextDecoder().decode(plaintext);
}

function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function render() {
  const keyword = search.value.trim().toLowerCase();
  const matched = records.filter(item =>
    !keyword || item.student.toLowerCase().includes(keyword)
  );
  results.innerHTML = "";
  matched.forEach(item => results.append(renderStudent(item)));
  count.textContent = `显示 ${matched.length} / ${records.length} 人`;
}

function renderStudent(item) {
  const node = template.content.cloneNode(true);
  const card = node.querySelector(".student-card");
  card.dataset.student = item.student;
  node.querySelector(".student-name").textContent = item.student;
  node.querySelector(".paper").textContent = `${item.paper}卷 · ${item.level}`;
  node.querySelector(".total strong").textContent = Number(item.score).toFixed(2);
  node.querySelector(".comment").textContent = item.comment;
  const sheets = node.querySelector(".sheets");
  item.sheets.forEach(sheet => sheets.append(renderSheet(sheet)));
  return node;
}

function renderSheet(sheet) {
  const detail = document.createElement("details");
  detail.open = sheet.deduction > 0;
  const deduction = sheet.deduction > 0
    ? `扣 ${sheet.deduction.toFixed(2)} 分`
    : "满分";
  detail.innerHTML = `
    <summary>
      <span><strong>${escapeHtml(sheet.sheet)}</strong><small>${escapeHtml(sheet.title)}</small></span>
      <span class="sheet-score">${sheet.score.toFixed(2)} / ${sheet.maxScore.toFixed(2)}</span>
      <span class="deduction">${deduction}</span>
    </summary>
    <div class="detail-body"></div>
  `;
  const body = detail.querySelector(".detail-body");
  if (!sheet.deductions.length) {
    body.innerHTML = `<p class="full">本 Sheet 无扣分点。</p>`;
    return detail;
  }
  body.innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>单元格</th><th>扣分</th><th>问题</th><th>学生/标准结果</th><th>公式</th></tr></thead>
      <tbody>${sheet.deductions.map(item => `
        <tr>
          <td><strong>${escapeHtml(item.cell)}</strong></td>
          <td>-${item.deduction.toFixed(3)}</td>
          <td><strong>${escapeHtml(item.status)}</strong><br>${escapeHtml(item.reason)}</td>
          <td>${escapeHtml(item.studentValue)}<br><small>标准：${escapeHtml(item.expectedValue)}</small></td>
          <td><code>${escapeHtml(item.studentFormula || "—")}</code></td>
        </tr>
      `).join("")}</tbody>
    </table></div>
  `;
  return detail;
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = String(value ?? "");
  return element.innerHTML;
}
