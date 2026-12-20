(() => {
  const dash = window.KiwoomDash;

  async function fetchMarketData(token, params) {
    const res = await fetch(`${dash.MOCK_HOST}/api/dostk/chart`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        authorization: `Bearer ${token}`,
        "api-id": "ka10081",
        "cont-yn": "N",
        "next-key": "",
      },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      if (res.status === 401) dash.invalidateToken("key4");
      throw new Error(`일봉 차트 통신 에러: ${res.status}`);
    }
    const data = await res.json();
    return data.stk_dt_pole_chart_qry || [];
  }

  async function fn_ka10080(
    token,
    data,
    cont_yn = "N",
    next_key = "",
    role = "key4",
  ) {
    const response = await fetch(`${dash.MOCK_HOST}/api/dostk/chart`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        authorization: `Bearer ${token}`,
        "cont-yn": cont_yn,
        "next-key": next_key,
        "api-id": "ka10080",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      if (response.status === 401 && role) dash.invalidateToken(role);
      throw new Error(`5분봉 차트 통신 에러: ${response.status}`);
    }
    const body = await response.json();
    if (Array.isArray(body.stk_min_pole_chart_qry))
      return body.stk_min_pole_chart_qry;
    return Object.values(body).find((v) => Array.isArray(v)) || [];
  }

  function formatChangeRate(currentPrice, prevClose) {
    if (!prevClose || prevClose <= 0) return { text: "-", cls: "rate-flat" };
    const rate = ((currentPrice - prevClose) / prevClose) * 100;
    const rounded = rate.toFixed(2);
    if (rate > 0) return { text: `+${rounded}%`, cls: "rate-up" };
    if (rate < 0) return { text: `${rounded}%`, cls: "rate-down" };
    return { text: "0.00%", cls: "rate-flat" };
  }

  function renderStockTitleWithRates(stkCd, stkNm, rawData) {
    const titleEl = document.getElementById("analysis-title");
    if (!titleEl) return;
    if (!rawData || !rawData.length) {
      titleEl.innerHTML = `${stkNm} (${stkCd})`;
      return;
    }

    const sorted = [...rawData].sort((a, b) =>
      String(b.dt || "").localeCompare(String(a.dt || "")),
    );
    const latest = sorted[0];
    const openPrc = Math.abs(dash.parsePrice(latest.open_pric));
    const highPrc = Math.abs(dash.parsePrice(latest.high_pric));
    const lowPrc = Math.abs(dash.parsePrice(latest.low_pric));
    const closePrc = Math.abs(dash.parsePrice(latest.cur_prc));
    const prevClose =
      sorted.length > 1
        ? Math.abs(dash.parsePrice(sorted[1].cur_prc))
        : latest.pred_pre !== undefined
          ? closePrc - dash.parseNetprps(latest.pred_pre)
          : 0;

    const o = formatChangeRate(openPrc, prevClose);
    const h = formatChangeRate(highPrc, prevClose);
    const l = formatChangeRate(lowPrc, prevClose);
    const c = formatChangeRate(closePrc, prevClose);

    titleEl.innerHTML = `
      <span>${stkNm} (${stkCd})</span>
      <span class="stock-rate-summary">
        시 <span class="${o.cls}">${o.text}</span> ·
        고 <span class="${h.cls}">${h.text}</span> ·
        저 <span class="${l.cls}">${l.text}</span> ·
        종 <span class="${c.cls}">${c.text}</span>
      </span>
    `;
  }

  function parseMinuteDateAndHm(rawTime) {
    const digits = String(rawTime || "").replace(/[^0-9]/g, "");
    if (digits.length >= 12) {
      return {
        dateStr: digits.slice(0, 8),
        hmStr: digits.slice(8, 12),
        hmNum: parseInt(digits.slice(8, 12), 10) || 0,
        sortKey: digits.slice(0, 14).padEnd(14, "0"),
      };
    }
    const hmStr = digits.slice(0, 4).padStart(4, "0");
    return {
      dateStr: "",
      hmStr,
      hmNum: parseInt(hmStr, 10) || 0,
      sortKey: hmStr.padEnd(14, "0"),
    };
  }

  function drawCandleChart(canvas, rawData, options = {}) {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    if (!rawData || !rawData.length) return;

    const chartType = options.chartType || "daily";
    const maxCount = options.maxCount || (chartType === "minute" ? 120 : 60);
    const order = options.order || "asc";

    let parsedData = rawData
      .map((item) => {
        const rawDate = String(
          item.dt || item.trde_dt || item.bsop_date || "",
        ).trim();
        const rawTm = String(item.cntr_tm || item.tm || item.time || "").trim();
        const label =
          chartType === "minute" ? rawTm || rawDate : rawDate || rawTm;
        let sortKey = label;
        let yearMonth = "";
        let minDate = "";
        let hmNum = 0;

        if (chartType === "daily") {
          const dDigits = rawDate.replace(/[^0-9]/g, "");
          sortKey = dDigits || label;
          yearMonth = dDigits.length >= 6 ? dDigits.slice(0, 6) : "";
        } else {
          const parsedTm = parseMinuteDateAndHm(rawTm || rawDate);
          sortKey = parsedTm.sortKey;
          minDate = parsedTm.dateStr;
          hmNum = parsedTm.hmNum;
        }

        return {
          label,
          sortKey,
          yearMonth,
          minDate,
          hmNum,
          open: Math.abs(dash.parsePrice(item.open_pric)),
          high: Math.abs(dash.parsePrice(item.high_pric)),
          low: Math.abs(dash.parsePrice(item.low_pric)),
          close: Math.abs(dash.parsePrice(item.cur_prc)),
        };
      })
      .filter((d) => d.label !== "");

    if (!parsedData.length) return;
    parsedData.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
    const chartData = parsedData.slice(0, maxCount);
    if (order === "asc")
      chartData.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    const paddingTop = 10;
    const paddingBottom = 10;
    const paddingLeft = 6;
    const rightAxisWidth = 46;
    const paddingRight = rightAxisWidth + 4;
    const highs = chartData.map((d) => d.high).filter((v) => v > 0);
    const lows = chartData.map((d) => d.low).filter((v) => v > 0);
    const maxPrice = highs.length ? Math.max(...highs) : 0;
    const minPrice = lows.length ? Math.min(...lows) : 0;
    const priceRange = maxPrice - minPrice || 1;
    const dataCount = chartData.length;
    const availableWidth = Math.max(10, width - paddingLeft - paddingRight);
    const xStep =
      dataCount > 1 ? availableWidth / (dataCount - 1) : availableWidth;
    const candleWidth = Math.max(
      2,
      Math.min(10, (availableWidth / Math.max(dataCount, 1)) * 0.65),
    );

    const getCanvasX = (i) =>
      dataCount === 1
        ? paddingLeft + availableWidth / 2
        : paddingLeft + i * xStep;
    const getCanvasY = (p) =>
      height -
      paddingBottom -
      ((p - minPrice) / priceRange) *
        Math.max(10, height - paddingTop - paddingBottom);

    for (let i = 1; i < chartData.length; i++) {
      const prev = chartData[i - 1];
      const curr = chartData[i];
      const x = getCanvasX(i) - xStep / 2;
      const monthChanged =
        chartType === "daily" &&
        prev.yearMonth &&
        curr.yearMonth &&
        prev.yearMonth !== curr.yearMonth;
      const dateChanged =
        chartType === "minute" &&
        prev.minDate &&
        curr.minDate &&
        prev.minDate !== curr.minDate;
      const sessionCrossed =
        chartType === "minute" &&
        ((prev.hmNum < 900 && curr.hmNum >= 900) ||
          (prev.hmNum < 1530 && curr.hmNum >= 1530));

      if (monthChanged || dateChanged || sessionCrossed) {
        ctx.save();
        ctx.strokeStyle = dateChanged ? "#94a3b8" : "#cbd5e1";
        ctx.lineWidth = dateChanged ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(x, paddingTop - 2);
        ctx.lineTo(x, height - paddingBottom + 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    chartData.forEach((candle, i) => {
      const x = getCanvasX(i);
      const yOpen = getCanvasY(candle.open);
      const yClose = getCanvasY(candle.close);
      const color =
        candle.close > candle.open
          ? "#e17055"
          : candle.close < candle.open
            ? "#0984e3"
            : "#7f8c8d";
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(x, getCanvasY(candle.high));
      ctx.lineTo(x, getCanvasY(candle.low));
      ctx.stroke();

      const bodyHeight = Math.abs(yClose - yOpen);
      if (bodyHeight === 0) {
        ctx.beginPath();
        ctx.moveTo(x - candleWidth / 2, yOpen);
        ctx.lineTo(x + candleWidth / 2, yOpen);
        ctx.stroke();
      } else {
        ctx.fillRect(
          x - candleWidth / 2,
          Math.min(yOpen, yClose),
          candleWidth,
          bodyHeight,
        );
      }
    });

    const axisX = width - paddingRight + 3;
    ctx.save();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(width - paddingRight, paddingTop - 2);
    ctx.lineTo(width - paddingRight, height - paddingBottom + 2);
    ctx.stroke();
    ctx.font = "9px Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#d63031";
    ctx.fillText(
      Math.round(maxPrice).toLocaleString(),
      axisX,
      Math.max(
        paddingTop,
        Math.min(height - paddingBottom, getCanvasY(maxPrice)),
      ),
    );
    ctx.fillStyle = "#0984e3";
    ctx.fillText(
      Math.round(minPrice).toLocaleString(),
      axisX,
      Math.max(
        paddingTop,
        Math.min(height - paddingBottom, getCanvasY(minPrice)),
      ),
    );
    ctx.restore();
  }

  async function loadStockAnalysis(stkCd, stkNm) {
    const msgEl = document.getElementById("stock-msg");
    const minuteMsgEl = document.getElementById("minute-msg");
    const titleEl = document.getElementById("analysis-title");
    const canvas = document.getElementById("stock-chart");
    const minuteCanvas = document.getElementById("minute-chart");

    if (msgEl) {
      msgEl.style.display = "block";
      msgEl.className = "chart-loading";
      msgEl.innerText = `[${stkNm}] 일봉 로딩 중...`;
    }
    if (minuteMsgEl) {
      minuteMsgEl.style.display = "block";
      minuteMsgEl.className = "chart-loading";
      minuteMsgEl.innerText = `[${stkNm}] 5분봉 로딩 중...`;
    }
    if (titleEl) titleEl.innerText = `${stkNm} (${stkCd})`;

    try {
      const token = await dash.fetchTokenByRole("key4");
      const [dailyResult, minuteResult] = await Promise.allSettled([
        fetchMarketData(token, {
          stk_cd: stkCd,
          base_dt: "20261231",
          upd_stkpc_tp: "0",
        }),
        fn_ka10080(
          token,
          {
            stk_cd: stkCd,
            tic_scope: "5",
            upd_stkpc_tp: "1",
            base_dt: "20261231",
          },
          "N",
          "",
          "key4",
        ),
      ]);

      if (dailyResult.status === "fulfilled") {
        const stockData = dailyResult.value;
        if (msgEl) {
          msgEl.style.display = stockData.length ? "none" : "block";
          if (!stockData.length) {
            msgEl.className = "no-data";
            msgEl.innerText = "일봉 데이터가 없습니다.";
          }
        }
        renderStockTitleWithRates(stkCd, stkNm, stockData);
        drawCandleChart(canvas, stockData, {
          chartType: "daily",
          maxCount: 60,
          order: "asc",
        });
      } else if (msgEl) {
        msgEl.style.display = "block";
        msgEl.className = "error";
        msgEl.innerText = `일봉 실패: ${dailyResult.reason.message}`;
        canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
      }

      if (minuteCanvas && minuteMsgEl) {
        if (
          minuteResult.status === "fulfilled" &&
          minuteResult.value.length > 0
        ) {
          minuteMsgEl.style.display = "none";
          drawCandleChart(minuteCanvas, minuteResult.value, {
            chartType: "minute",
            maxCount: 120,
            order: "asc",
          });
        } else if (minuteResult.status === "fulfilled") {
          minuteMsgEl.style.display = "block";
          minuteMsgEl.className = "no-data";
          minuteMsgEl.innerText = "5분봉 데이터가 없습니다.";
          minuteCanvas
            .getContext("2d")
            .clearRect(0, 0, minuteCanvas.width, minuteCanvas.height);
        } else {
          minuteMsgEl.style.display = "block";
          minuteMsgEl.className = "error";
          minuteMsgEl.innerText = `5분봉 실패: ${minuteResult.reason.message}`;
          minuteCanvas
            .getContext("2d")
            .clearRect(0, 0, minuteCanvas.width, minuteCanvas.height);
        }
      }
    } catch (err) {
      if (msgEl) {
        msgEl.style.display = "block";
        msgEl.className = "error";
        msgEl.innerText = `로드 실패: ${err.message}`;
      }
      if (minuteMsgEl) {
        minuteMsgEl.style.display = "block";
        minuteMsgEl.className = "error";
        minuteMsgEl.innerText = `로드 실패: ${err.message}`;
      }
    }
  }

  dash.loadStockAnalysis = loadStockAnalysis;
})();
