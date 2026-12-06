const mongoose = require("mongoose");
const Product = require("../models/Product");
const Restock = require("../models/Restock");
const Sale = require("../models/Sale");

// days are counted in the store's time zone, not the server's clock
const TIMEZONE = "Asia/Manila";
const OFFSET = "+08:00";
const DAY_MS = 24 * 60 * 60 * 1000;
const CHART_DAYS = 31;
const SPANS = { week: 7, month: 30 };

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dayKey = (date) => dayFormat.format(date); // "2026-12-06"
const addDays = (key, n) =>
  new Date(new Date(key + "T00:00:00Z").getTime() + n * DAY_MS).toISOString().slice(0, 10);
const startOfDay = (key) => new Date(key + "T00:00:00" + OFFSET);

exports.sales = async (req, res) => {
  try {
    const period = ["week", "month", "all"].includes(req.query.period)
      ? req.query.period
      : "week";
    const storeId = new mongoose.Types.ObjectId(req.user.storeId);
    const todayKey = dayKey(new Date());

    let fromKey;
    if (SPANS[period]) {
      fromKey = addDays(todayKey, -(SPANS[period] - 1));
    } else {
      const first = await Sale.findOne({ storeId }).sort("createdAt").select("createdAt").lean();
      fromKey = first ? dayKey(first.createdAt) : todayKey;
    }

    const match = { storeId, createdAt: { $gte: startOfDay(fromKey) } };
    const restockMatch = period === "all" ? { storeId } : match;
    const dayGroup = {
      $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: TIMEZONE },
    };
    const pieces = { $ifNull: ["$pieces", "$quantity"] };

    const [soldAgg, saleDays, products, receivedAgg, receivedDays] = await Promise.all([
      Sale.aggregate([
        { $match: match },
        {
          $group: {
            _id: "$productId",
            name: { $first: "$productName" },
            units: { $sum: "$quantity" },
            revenue: { $sum: "$total" },
          },
        },
      ]),
      Sale.aggregate([
        { $match: match },
        {
          $group: {
            _id: dayGroup,
            count: { $sum: 1 },
            units: { $sum: "$quantity" },
            revenue: { $sum: "$total" },
          },
        },
      ]),
      Product.find({ storeId }).select("name quantity").lean(),
      Restock.aggregate([
        { $match: restockMatch },
        { $group: { _id: null, count: { $sum: 1 }, pieces: { $sum: pieces } } },
      ]),
      Restock.aggregate([
        { $match: restockMatch },
        { $group: { _id: dayGroup, pieces: { $sum: pieces } } },
      ]),
    ]);

    // every day in the period, including days with no sales
    const days = [];
    for (let k = fromKey; k <= todayKey; k = addDays(k, 1)) days.push(k);

    const saleMap = new Map(saleDays.map((d) => [d._id, d]));
    const receivedMap = new Map(receivedDays.map((d) => [d._id, d]));

    const totals = saleDays.reduce(
      (t, d) => ({
        count: t.count + d.count,
        units: t.units + d.units,
        revenue: t.revenue + d.revenue,
      }),
      { count: 0, units: 0, revenue: 0 }
    );

    const asDay = (d) => ({ date: d._id, revenue: d.revenue, count: d.count, units: d.units });
    const byBest = [...saleDays].sort((a, b) => b.revenue - a.revenue || b.count - a.count);
    const byWorst = [...saleDays].sort((a, b) => a.revenue - b.revenue || a.count - b.count);
    const bestDay = byBest.length ? asDay(byBest[0]) : null;
    const worstDay = byWorst.length ? asDay(byWorst[0]) : null;

    const chartDays = days.slice(-CHART_DAYS);
    const series = chartDays.map((k) => {
      const d = saleMap.get(k);
      return {
        date: k,
        revenue: d ? d.revenue : 0,
        count: d ? d.count : 0,
        units: d ? d.units : 0,
      };
    });
    const receivedSeries = chartDays.map((k) => {
      const d = receivedMap.get(k);
      return { date: k, pieces: d ? d.pieces : 0 };
    });

    const bestSellers = [...soldAgg]
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, 5)
      .map((s) => ({ id: s._id, name: s.name, units: s.units, revenue: s.revenue }));

    // every current product counts, so items that never sold show up with 0
    const soldMap = new Map(soldAgg.map((s) => [String(s._id), s]));
    const leastSold = products
      .map((p) => {
        const s = soldMap.get(String(p._id));
        return {
          id: p._id,
          name: p.name,
          stock: p.quantity,
          units: s ? s.units : 0,
          revenue: s ? s.revenue : 0,
        };
      })
      .sort((a, b) => a.units - b.units || a.name.localeCompare(b.name))
      .slice(0, 5);

    const r = receivedAgg[0] || { count: 0, pieces: 0 };

    res.json({
      period,
      fromKey,
      summary: {
        count: totals.count,
        units: totals.units,
        revenue: totals.revenue,
        days: days.length,
        daysWithoutSales: days.length - saleDays.length,
        averagePerDay: days.length ? totals.revenue / days.length : 0,
      },
      bestDay,
      worstDay,
      series,
      bestSellers,
      leastSold,
      received: { count: r.count, pieces: r.pieces },
      receivedSeries,
      productCount: products.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};