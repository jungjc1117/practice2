(() => {
  const dash = (window.KiwoomDash = window.KiwoomDash || {});
  const MOCK_HOST = "https://mockapi.kiwoom.com";
  
  (() => {
  const MOCK_HOST = "https://mockapi.kiwoom.com";

  const ACCESS_CONFIGS = {
    key1: {
      grant_type: "client_credentials",
      appkey: "hqOoWVrlLOEyJnU6eBgLLpoJu1trc1ybpumUh1BcZVQ",
      secretkey: "bG9YRJUUJ4nHET6PjG8mUfJ92VSFp4rraZRfwFMv5_E",
    },
    key2: {
      grant_type: "client_credentials",
      appkey: "SHFjSghGFFMcXTIZ3zGWXWHD5vWmQeVzLfZNBhrkz6g",
      secretkey: "8NLtoqQY4jBWUOIkxB-m8qsQpz4bTTUyKva_-4iIenc",
    },
    key3: {
      grant_type: "client_credentials",
      appkey: "lNpuUCkQm8Sn_je8vBBJB3m0F7xkl9gIFOLhvoNqZFg",
      secretkey: "xR7FF_MhhaR1QRxQK6zjVEaEySF1-JxZZcjrwUsXJkI",
    },
    key4: {
      grant_type: "client_credentials",
      appkey: "9mwHnd_-SiTTLjr7y-tRwGT7Wre5ZAaMzAEg7dEpVT4",
      secretkey: "UvkdjoU9UQzcAPbkQJ-0tKGbRAa5bwmoAPgL07I3GUU",
    },
  };

  const tokenCacheByKey = {
    key1: null,
    key2: null,
    key3: null,
    key4: null,
  };

  const rankTableStore = new Map();
  const checkedRankKeys = new Set();

  const progRankKospiAmt = {
    trde_upper_tp: "2",
    amt_qty_tp: "1",
    mrkt_tp: "P00101",
    stex_tp: "3",
  };
  const progRankKospiQty = {
    trde_upper_tp: "2",
    amt_qty_tp: "2",
    mrkt_tp: "P00101",
    stex_tp: "3",
  };
  const progRankKosdaqAmt = {
    trde_upper_tp: "2",
    amt_qty_tp: "1",
    mrkt_tp: "P10102",
    stex_tp: "3",
  };
  const progRankKosdaqQty = {
    trde_upper_tp: "2",
    amt_qty_tp: "2",
    mrkt_tp: "P10102",
    stex_tp: "3",
  };

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function fetchTokenByRole(role) {
    if (tokenCacheByKey[role]) return tokenCacheByKey[role];
    const params = ACCESS_CONFIGS[role];
    if (!params) throw new Error(`알 수 없는 키 역할: ${role}`);

    const res = await fetch(`${MOCK_HOST}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json;charset=UTF-8" },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`[${role}] 토큰 발급 에러: ${res.status}`);
    const data = await res.json();
    const token = data.token || data.access_token;
    if (!token) {
      throw new Error(
        `[${role}] 토큰 응답 비어있음 (${data.return_msg || "확인필요"})`,
      );
    }
    tokenCacheByKey[role] = token;
    return token;
  }

  function invalidateToken(role) {
    if (role && Object.prototype.hasOwnProperty.call(tokenCacheByKey, role)) {
      tokenCacheByKey[role] = null;
    }
  }

  function parsePrice(value) {
    if (!value) return 0;
    const cleanValue = String(value).replace(/[^0-9.-]/g, "");
    return parseFloat(cleanValue) || 0;
  }

  function parseNetprps(value) {
    if (!value) return 0;
    const cleanValue = String(value)
      .replace(/--/g, "-")
      .replace(/\+/g, "")
      .replace(/,/g, "");
    return parseFloat(cleanValue) || 0;
  }

  function timeToSeconds(hhmmss) {
    const s = String(hhmmss).padStart(6, "0");
    const hh = parseInt(s.slice(0, 2), 10) || 0;
    const mm = parseInt(s.slice(2, 4), 10) || 0;
    const ss = parseInt(s.slice(4, 6), 10) || 0;
    return hh * 3600 + mm * 60 + ss;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMarketIntersectionUnion(
    marketPrefix,
    marketLabel,
    outputId,
    metaId,
  ) {
    const outEl = document.getElementById(outputId);
    const metaEl = document.getElementById(metaId);
    if (!outEl || !metaEl) return;

    const selectedKeys = Array.from(checkedRankKeys).filter(
      (k) => k.startsWith(marketPrefix) && rankTableStore.has(k),
    );

    if (selectedKeys.length === 0) {
      metaEl.innerText = "선택된 항목 없음";
      outEl.innerHTML = `<div class="table-empty">${marketLabel} 항목 박스를 선택하면 공통 종목(stk_nm)과 열 합집합이 표시됩니다.</div>`;
      return;
    }

    const selectedModels = selectedKeys.map((k) => rankTableStore.get(k));
    const nameSets = selectedModels.map((m) => new Set(m.rowsByName.keys()));
    const commonNames = Array.from(nameSets[0]).filter((nm) =>
      nameSets.slice(1).every((s) => s.has(nm)),
    );

    const mergedCols = [];
    selectedModels.forEach((m, tIdx) => {
      m.columns.forEach((col, cIdx) => {
        mergedCols.push({
          tIdx,
          cIdx,
          label: `[${m.label}] ${col.header}`,
          align: col.align,
        });
      });
    });

    metaEl.innerText = `선택 ${selectedModels.length}개 · 교집합 ${commonNames.length}종목 · 합집합 ${mergedCols.length}열`;

    if (commonNames.length === 0) {
      outEl.innerHTML = `<div class="table-empty">선택된 ${marketLabel} 항목 간 공통 종목(stk_nm)이 없습니다.</div>`;
      return;
    }

    const thHtml = `
      <tr>
        <th>종목명(stk_nm)</th>
        ${mergedCols
          .map(
            (c) =>
              `<th style="text-align:${c.align};">${escapeHtml(c.label)}</th>`,
          )
          .join("")}
      </tr>
    `;

    const trHtml = commonNames
      .map((nm) => {
        const firstRow = selectedModels[0].rowsByName.get(nm);
        const code = firstRow ? firstRow.code : "";
        const tds = mergedCols
          .map((c) => {
            const rowObj = selectedModels[c.tIdx].rowsByName.get(nm);
            const valHtml = rowObj ? rowObj.cells[c.cIdx] : "-";
            return `<td style="text-align:${c.align};">${valHtml}</td>`;
          })
          .join("");

        return `
          <tr data-code="${escapeHtml(code)}" data-name="${escapeHtml(nm)}">
            <td><strong>${escapeHtml(nm)}</strong></td>
            ${tds}
          </tr>
        `;
      })
      .join("");

    outEl.innerHTML = `
      <div class="union-table-wrapper">
        <table class="union-table">
          <thead>${thHtml}</thead>
          <tbody>${trHtml}</tbody>
        </table>
      </div>
    `;
  }

  function rebuildIntersectionUnionTable() {
    renderMarketIntersectionUnion(
      "kospi-",
      "코스피",
      "intersection-union-output-kospi",
      "union-meta-kospi",
    );
    renderMarketIntersectionUnion(
      "kosdaq-",
      "코스닥",
      "intersection-union-output-kosdaq",
      "union-meta-kosdaq",
    );
  }

  function toggleRankFilterBox(boxEl) {
    if (!boxEl) return;
    const key = boxEl.getAttribute("data-rank-key");
    if (!key) return;

    if (checkedRankKeys.has(key)) {
      checkedRankKeys.delete(key);
      boxEl.classList.remove("is-selected");
    } else {
      checkedRankKeys.add(key);
      boxEl.classList.add("is-selected");
    }
    rebuildIntersectionUnionTable();
  }

  async function runRankTask(containerId, label, fetchFn, buildFn) {
    const el = document.getElementById(containerId);
    try {
      const data = await fetchFn();
      if (el) el.innerHTML = buildFn(containerId, label, data);
      if (checkedRankKeys.has(containerId)) {
        rebuildIntersectionUnionTable();
      }
      return data;
    } catch (err) {
      console.error(`${containerId} 실패:`, err);
      if (el) {
        el.innerHTML = `<div class="error">조회 실패 (${err.message})</div>`;
      }
      return [];
    } finally {
      await delay(1000);
    }
  }

  async function fetchProgramData(token, params) {
    const res = await fetch(`${MOCK_HOST}/api/dostk/stkinfo`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        authorization: `Bearer ${token}`,
        "api-id": "ka90003",
        "cont-yn": "N",
        "next-key": "",
      },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      if (res.status === 401) invalidateToken("key1");
      throw new Error(`프로그램 통신 에러: ${res.status}`);
    }
    const data = await res.json();
    return data.prm_netprps_upper_50 || [];
  }

  function buildProgramTableModel(rankKey, label, rawData, mode = "amount") {
    const valHeader = mode === "amount" ? "대금(억)" : "거래량(주)";
    const columns = [{ header: valHeader, align: "center" }];
    const rowsByName = new Map();
    const targetData = rawData || [];

    const bodyHtml = targetData
      .map((item) => {
        const name = String(item.stk_nm || "").trim();
        const code = String(item.stk_cd || "").trim();
        const accQty = parseFloat(item.acc_trde_qty) || 0;
        const curPrc = Math.abs(parsePrice(item.cur_prc));
        const valText =
          mode === "amount"
            ? Math.round((curPrc * accQty) / 100000000).toLocaleString()
            : Math.round(accQty).toLocaleString();

        const cell0Html = `<span style="font-weight: 500;">${escapeHtml(valText)}</span>`;
        if (name) rowsByName.set(name, { code, name, cells: [cell0Html] });

        return `
          <tr data-code="${escapeHtml(code)}" data-name="${escapeHtml(name)}">
            <td><strong>${escapeHtml(name || "-")}</strong></td>
            <td style="text-align: center; padding-right: 4px; font-weight: 500;">${escapeHtml(valText)}</td>
          </tr>
        `;
      })
      .join("");

    rankTableStore.set(rankKey, { label, columns, rowsByName });
    if (!targetData.length)
      return `<div class="table-empty">조회 데이터 없음.</div>`;

    return `
      <div class="table-wrapper">
        <table class="rank-table rank-table-2">
          <thead>
            <tr>
              <th>종목명</th>
              <th style="text-align: center; padding-right: 4px;">${escapeHtml(valHeader)}</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
    `;
  }

  async function loadProgramRanks() {
    try {
      const token = await fetchTokenByRole("key1");
      const kpProgAmt = await runRankTask(
        "kospi-prog-amt-rank",
        "프로그램",
        () => fetchProgramData(token, progRankKospiAmt),
        (k, l, d) => buildProgramTableModel(k, l, d, "amount"),
      );
      await runRankTask(
        "kospi-prog-qty-rank",
        "프로그램",
        () => fetchProgramData(token, progRankKospiQty),
        (k, l, d) => buildProgramTableModel(k, l, d, "quantity"),
      );
      const kdProgAmt = await runRankTask(
        "kosdaq-prog-amt-rank",
        "프로그램",
        () => fetchProgramData(token, progRankKosdaqAmt),
        (k, l, d) => buildProgramTableModel(k, l, d, "amount"),
      );
      await runRankTask(
        "kosdaq-prog-qty-rank",
        "프로그램",
        () => fetchProgramData(token, progRankKosdaqQty),
        (k, l, d) => buildProgramTableModel(k, l, d, "quantity"),
      );

      const first = kpProgAmt[0] || kdProgAmt[0];
      return first ? { code: first.stk_cd, name: first.stk_nm } : null;
    } catch (err) {
      [
        "kospi-prog-amt-rank",
        "kospi-prog-qty-rank",
        "kosdaq-prog-amt-rank",
        "kosdaq-prog-qty-rank",
      ].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="error">${err.message}</div>`;
      });
      return null;
    }
  }

  window.KiwoomDash = Object.assign(window.KiwoomDash || {}, {
    MOCK_HOST,
    tokenCacheByKey,
    rankTableStore,
    checkedRankKeys,
    delay,
    fetchTokenByRole,
    invalidateToken,
    parsePrice,
    parseNetprps,
    timeToSeconds,
    escapeHtml,
    runRankTask,
    rebuildIntersectionUnionTable,
    toggleRankFilterBox,
    loadProgramRanks,
  });

  document.addEventListener("keydown", (e) => {
    const box = e.target.closest(".rank-filter-box");
    if (!box) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleRankFilterBox(box);
    }
  });

  document.addEventListener("click", (e) => {
    const filterBox = e.target.closest(".rank-filter-box");
    if (filterBox) {
      toggleRankFilterBox(filterBox);
      return;
    }

    if (e.target && e.target.id === "btn-fetch-program-charts") {
      window.KiwoomDash.loadAllProgramCharts?.();
      return;
    }

    const row = e.target.closest("tr[data-code]");
    if (!row) return;
    const code = row.getAttribute("data-code");
    const name = row.getAttribute("data-name");
    if (!code) return;

    document
      .querySelectorAll(".rank-table tbody tr, .union-table tbody tr")
      .forEach((tr) => tr.classList.remove("selected-row"));
    document
      .querySelectorAll(`tr[data-code="${code}"]`)
      .forEach((tr) => tr.classList.add("selected-row"));

    window.KiwoomDash.loadStockAnalysis?.(code, name);
  });

  document.addEventListener("DOMContentLoaded", async () => {
    const dash = window.KiwoomDash;
    const [progFirst, , , volFirst] = await Promise.all([
      dash.loadProgramRanks?.(),
      dash.loadForeignRanks?.(),
      dash.loadInstitutionRanks?.(),
      dash.loadVolumeRanks?.(),
    ]);

    const initialStock = progFirst || volFirst;
    const titleEl = document.getElementById("analysis-title");
    if (
      titleEl &&
      titleEl.innerText.includes("선택된 종목 없음") &&
      initialStock?.code
    ) {
      dash.loadStockAnalysis?.(initialStock.code, initialStock.name);
      setTimeout(() => {
        document
          .querySelectorAll(`tr[data-code="${initialStock.code}"]`)
          .forEach((row) => row.classList.add("selected-row"));
      }, 300);
    }
  });
})();

  Object.assign(dash, {
    MOCK_HOST,
    tokenCacheByKey,
    rankTableStore,
    checkedRankKeys,
    delay,
    fetchTokenByRole,
    invalidateToken,
    parsePrice,
    parseNetprps,
    timeToSeconds,
    escapeHtml,
    runRankTask,
    rebuildIntersectionUnionTable,
    toggleRankFilterBox,
    loadProgramRanks,
  });
