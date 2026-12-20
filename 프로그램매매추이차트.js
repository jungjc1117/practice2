(() => {
  const dash = window.KiwoomDash;
  let isLoadingProgramCharts = false;

  const progTrendKospiAmt = {
    date: "20261231",
    amt_qty_tp: "1",
    mrkt_tp: "P00101",
    min_tic_tp: "1",
    stex_tp: "1",
  };
  const progTrendKosdaqAmt = {
    date: "20261231",
    amt_qty_tp: "1",
    mrkt_tp: "P10102",
    min_tic_tp: "1",
    stex_tp: "1",
  };
  const progTrendKospiQty = {
    date: "20261231",
    amt_qty_tp: "2",
    mrkt_tp: "P00101",
    min_tic_tp: "1",
    stex_tp: "1",
  };
  const progTrendKosdaqQty = {
    date: "20261231",
    amt_qty_tp: "2",
    mrkt_tp: "P10102",
    min_tic_tp: "1",
    stex_tp: "1",
  };

  async function fetchProgramMarketTrendPage(
    token,
    params,
    contYn = "N",
    nextKey = "",
    role = "key1",
  ) {
    const response = await fetch(`${dash.MOCK_HOST}/api/dostk/mrkcond`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        authorization: `Bearer ${token}`,
        "cont-yn": contYn,
        "next-key": nextKey,
        "api-id": "ka90005",
      },
      body: JSON.stringify(params),
    });
    if (!response.ok) {
      if (response.status === 401 && role) dash.invalidateToken(role);
      throw new Error(`시장 통신 에러: ${response.status}`);
    }
    return {
      items: (await response.json()).prm_trde_trnsn || [],
      contYn: response.headers.get("cont-yn") || "N",
      nextKey: response.headers.get("next-key") || "",
    };
  }

  async function fetchMarketTrendData(
    token,
    params,
    targetStartTime = "080000",
    maxPages = 15,
    role = "key1",
  ) {
    let allItems = [];
    let contYn = "N";
    let nextKey = "";

    for (let page = 0; page < maxPages; page++) {
      const result = await fetchProgramMarketTrendPage(
        token,
        params,
        contYn,
        nextKey,
        role,
      );
      if (!result.items.length) break;
      allItems = allItems.concat(result.items);

      const times = result.items
        .map((it) => String(it.cntr_tm || "").padStart(6, "0"))
        .filter(Boolean);
      const minTimeInPage = times.length
        ? times.reduce((a, b) => (a < b ? a : b))
        : "";

      if (
        result.contYn === "Y" &&
        result.nextKey &&
        (!minTimeInPage || minTimeInPage > targetStartTime)
      ) {
        contYn = "Y";
        nextKey = result.nextKey;
        await dash.delay(1000);
      } else {
        break;
      }
    }

    const uniqueByTime = new Map();
    for (const item of allItems) {
      const t = String(item.cntr_tm || "").padStart(6, "0");
      if (!t || t < targetStartTime) continue;
      if (!uniqueByTime.has(t)) uniqueByTime.set(t, { ...item, cntr_tm: t });
    }
    return Array.from(uniqueByTime.values()).sort((a, b) =>
      a.cntr_tm.localeCompare(b.cntr_tm),
    );
  }

  function renderTwoSeriesChart(canvasId, msgId, seriesPoints) {
    const canvas = document.getElementById(canvasId);
    const msgDiv = document.getElementById(msgId);
    if (!canvas) return;

    if (!seriesPoints || !seriesPoints.length) {
      if (msgDiv) {
        msgDiv.style.display = "block";
        msgDiv.className = "no-data";
        msgDiv.innerText = "HHmm00 데이터가 없습니다.";
      }
      canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    if (msgDiv) msgDiv.style.display = "none";

    const startSec = 8 * 3600;
    const endSec = 20 * 3600;
    const totalSecRange = endSec - startSec;
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const paddingY = 6;
    const paddingX = 6;
    const usableHeight = height - paddingY * 2;
    const availableWidth = width - paddingX * 2;

    const allValues = seriesPoints.flatMap((d) => [d.lineA, d.lineB]);
    const absRange = Math.max(
      Math.abs(Math.max(...allValues, 0)),
      Math.abs(Math.min(...allValues, 0)),
      1,
    );

    const getY = (val) =>
      paddingY + usableHeight / 2 - (val / absRange) * (usableHeight / 2);
    const getXBySec = (sec) =>
      paddingX + ((sec - startSec) / totalSecRange) * availableWidth;

    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 0.8;
    for (let i = 0; i <= 12; i++) {
      const x = paddingX + (i / 12) * availableWidth;
      ctx.beginPath();
      ctx.moveTo(x, paddingY);
      ctx.lineTo(x, height - paddingY);
      ctx.stroke();
    }

    const zeroY = getY(0);
    ctx.save();
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = "#b2bec3";
    ctx.beginPath();
    ctx.moveTo(paddingX, zeroY);
    ctx.lineTo(width - paddingX, zeroY);
    ctx.stroke();
    ctx.restore();

    const drawSeries = (getter, color) => {
      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.lineJoin = "round";
      seriesPoints.forEach((pt, idx) => {
        const x = getXBySec(pt.sec);
        const y = getY(getter(pt));
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    };

    drawSeries((d) => d.lineB, "#0984e3");
    drawSeries((d) => d.lineA, "#e17055");
  }

  function drawProgramLineChart(canvasId, msgId, rawData, mode = "amount") {
    if (!rawData || !rawData.length)
      return renderTwoSeriesChart(canvasId, msgId, []);
    const arbField =
      mode === "quantity" ? "dfrt_trde_netprps_qty" : "dfrt_trde_netprps";
    const nonArbField =
      mode === "quantity"
        ? "ndiffpro_trde_netprps_qty"
        : "ndiffpro_trde_netprps";
    const startSec = 8 * 3600;
    const endSec = 20 * 3600;

    const points = rawData
      .map((item) => {
        const t = String(item.cntr_tm || "").padStart(6, "0");
        if (!t || !t.endsWith("00")) return null;
        const sec = dash.timeToSeconds(t);
        if (sec < startSec || sec > endSec) return null;
        return {
          time: t,
          sec,
          lineA: dash.parseNetprps(item[arbField]),
          lineB: dash.parseNetprps(item[nonArbField]),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.sec - b.sec);

    renderTwoSeriesChart(canvasId, msgId, points);
  }

  async function runChartTask(label, msgId, fn) {
    const msgEl = document.getElementById(msgId);
    if (msgEl) {
      msgEl.style.display = "block";
      msgEl.className = "chart-loading";
      msgEl.innerText = "로딩 중...";
    }
    try {
      await fn();
    } catch (err) {
      console.error(`${label} 실패:`, err);
      if (msgEl) {
        msgEl.style.display = "block";
        msgEl.className = "error";
        msgEl.innerText = `로드 실패: ${err.message}`;
      }
    }
    await dash.delay(1000);
  }

  async function loadAllProgramCharts() {
    if (isLoadingProgramCharts) return;
    isLoadingProgramCharts = true;
    const btn = document.getElementById("btn-fetch-program-charts");
    if (btn) {
      btn.disabled = true;
      btn.innerText = "조회 중...";
    }

    try {
      await Promise.all([
        runChartTask(
          "코스피프로그램차트(금액)",
          "msg-kospi-prog-amt",
          async () => {
            const token = await dash.fetchTokenByRole("key1");
            const data = await fetchMarketTrendData(
              token,
              progTrendKospiAmt,
              "080000",
              15,
              "key1",
            );
            drawProgramLineChart(
              "canvas-kospi-prog-amt",
              "msg-kospi-prog-amt",
              data,
              "amount",
            );
          },
        ),
        runChartTask(
          "코스피프로그램차트(수량)",
          "msg-kospi-prog-qty",
          async () => {
            const token = await dash.fetchTokenByRole("key2");
            const data = await fetchMarketTrendData(
              token,
              progTrendKospiQty,
              "080000",
              15,
              "key2",
            );
            drawProgramLineChart(
              "canvas-kospi-prog-qty",
              "msg-kospi-prog-qty",
              data,
              "quantity",
            );
          },
        ),
        runChartTask(
          "코스닥프로그램차트(금액)",
          "msg-kosdaq-prog-amt",
          async () => {
            const token = await dash.fetchTokenByRole("key3");
            const data = await fetchMarketTrendData(
              token,
              progTrendKosdaqAmt,
              "080000",
              15,
              "key3",
            );
            drawProgramLineChart(
              "canvas-kosdaq-prog-amt",
              "msg-kosdaq-prog-amt",
              data,
              "amount",
            );
          },
        ),
        runChartTask(
          "코스닥프로그램차트(수량)",
          "msg-kosdaq-prog-qty",
          async () => {
            const token = await dash.fetchTokenByRole("key4");
            const data = await fetchMarketTrendData(
              token,
              progTrendKosdaqQty,
              "080000",
              15,
              "key4",
            );
            drawProgramLineChart(
              "canvas-kosdaq-prog-qty",
              "msg-kosdaq-prog-qty",
              data,
              "quantity",
            );
          },
        ),
      ]);
    } finally {
      isLoadingProgramCharts = false;
      if (btn) {
        btn.disabled = false;
        btn.innerText = "프로그램 차트 조회";
      }
    }
  }

  dash.loadAllProgramCharts = loadAllProgramCharts;
})();
