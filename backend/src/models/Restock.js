const mongoose = require("mongoose");

const restockSchema = new mongoose.Schema(
  {
    storeId: { type: mongoose.Schema.Types.ObjectId, ref: "Store", required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String },
    quantity: { type: Number, required: true, min: 1 }, // amount received, counted in `unit`
    unit: { type: String, trim: true, default: "pcs" },
    unitsPerPack: { type: Number, min: 1, default: 1 },
    pieces: { type: Number, min: 1 }, // quantity x unitsPerPack, the amount added to stock
    newExpiryDate: { type: Date },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model("Restock", restockSchema);