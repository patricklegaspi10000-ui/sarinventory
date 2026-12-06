const mongoose = require("mongoose");
const Restock = require("../models/Restock");
const Sale = require("../models/Sale");

function startOf(period) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (period === "today") return d;
  if (period === "week") {
    d.setDate(d.getDate() - 6);
    return d;
  }
  if (period === "month") {
    d.setDate(d.getDate() - 29);
    return d;
  }
  return null; // all time
}

exports.list = async (req, res) => {
  try {
    const { productId, type, period } = req.query;
    const filter = { storeId: new mongoose.Types.ObjectId(req.user.storeId) };

    if (productId) {
      if (!mongoose.isValidObjectId(productId)) {
        return res.status(400).json({ message: "Choose a valid product" });
      }
      filter.productId = new mongoose.Types.ObjectId(productId);
    }
    const from = startOf(period);
    if (from) filter.createdAt = { $gte: from };

    const wantIn = type !== "out";
    const wantOut = type !== "in";

    const [restocks, sales, inAgg, outAgg] = await Promise.all([
      wantIn
        ? Restock.find(filter)
            .sort("-createdAt")
            .limit(200)
            .populate("receivedBy", "name")
            .populate("productId", "name")
        : [],
      wantOut
        ? Sale.find(filter).sort("-createdAt").limit(200).populate("soldBy", "name")
        : [],
      wantIn
        ? Restock.aggregate([
            { $match: filter },
            { $group: { _id: null, pieces: { $sum: { $ifNull: ["$pieces", "$quantity"] } } } },
          ])
        : [],
      wantOut
        ? Sale.aggregate([
            { $match: filter },
            { $group: { _id: null, pieces: { $sum: "$quantity" } } },
          ])
        : [],
    ]);

    const items = [
      ...restocks.map((r) => ({
        id: r._id,
        type: "in",
        productId: r.productId ? r.productId._id : null,
        productName: r.productName || (r.productId && r.productId.name) || "Deleted product",
        quantity: r.quantity,
        unit: r.unit || "pcs",
        unitsPerPack: r.unitsPerPack || 1,
        pieces: r.pieces || r.quantity,
        by: r.receivedBy ? r.receivedBy.name : "",
        at: r.createdAt,
      })),
      ...sales.map((s) => ({
        id: s._id,
        type: "out",
        productId: s.productId,
        productName: s.productName,
        quantity: s.quantity,
        unit: "pcs",
        unitsPerPack: 1,
        pieces: s.quantity,
        total: s.total,
        by: s.soldBy ? s.soldBy.name : "",
        at: s.createdAt,
      })),
    ]
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 200);

    res.json({
      items,
      totals: {
        received: inAgg[0] ? inAgg[0].pieces : 0,
        sold: outAgg[0] ? outAgg[0].pieces : 0,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};