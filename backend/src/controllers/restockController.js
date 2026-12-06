const mongoose = require("mongoose");
const Product = require("../models/Product");
const Restock = require("../models/Restock");

exports.create = async (req, res) => {
  try {
    const { productId, quantity, unit, unitsPerPack, newExpiryDate } = req.body;
    const qty = Number(quantity);
    const receivedUnit = String(unit || "pcs").trim().toLowerCase() || "pcs";
    const perPack = receivedUnit === "pcs" ? 1 : Number(unitsPerPack || 1);

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: "Choose a product" });
    }
    if (!Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ message: "Enter a valid quantity" });
    }
    if (receivedUnit.length > 20) {
      return res.status(400).json({ message: "Unit name is too long" });
    }
    if (!Number.isInteger(perPack) || perPack < 1) {
      return res.status(400).json({ message: "Enter how many pieces are in each pack" });
    }

    const pieces = qty * perPack;
    const update = { $inc: { quantity: pieces } };
    if (newExpiryDate) update.$set = { expiryDate: newExpiryDate };

    const product = await Product.findOneAndUpdate(
      { _id: productId, storeId: req.user.storeId },
      update,
      { new: true }
    );
    if (!product) return res.status(404).json({ message: "Product not found" });

    let restock;
    try {
      restock = await Restock.create({
        storeId: req.user.storeId,
        productId: product._id,
        productName: product.name,
        quantity: qty,
        unit: receivedUnit,
        unitsPerPack: perPack,
        pieces,
        newExpiryDate: newExpiryDate || undefined,
        receivedBy: req.user.id,
      });
    } catch (err) {
      await Product.updateOne({ _id: product._id }, { $inc: { quantity: -pieces } });
      throw err;
    }

    res.status(201).json({ restock, quantity: product.quantity, pieces });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};