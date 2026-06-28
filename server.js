const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
app.use(cors());
app.use(bodyParser.json());

mongoose.connect('mongodb://127.0.0.1:27017/pos_final_v8')
  .then(async () => {
    console.log("✅ MongoDB Connected");
    await seedData();
  })
  .catch(err => console.log(err));

const OrderSchema = new mongoose.Schema({
  orderId: String, items: Array, total: Number, paymentMethod: String, location: String,
  status: { type: String, default: 'Preparing' },
  createdAt: { type: Date, default: Date.now }
});
const Order = mongoose.model('Order', OrderSchema);

const ProductSchema = new mongoose.Schema({ name: String, price: Number, image: String, stock: { type: Number, default: 20 } });
const Product = mongoose.model('Product', ProductSchema);

const UserSchema = new mongoose.Schema({ username: String, password: String, role: String });
const User = mongoose.model('User', UserSchema);

const SettingSchema = new mongoose.Schema({ key: String, value: String });
const Setting = mongoose.model('Setting', SettingSchema);

async function seedData() {
  if ((await Product.countDocuments()) === 0) {
    await Product.insertMany([
      { name: "Cheese Burger", price: 150, stock: 20, image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&q=80" },
      { name: "Double Patty", price: 200, stock: 15, image: "https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=500&q=80" },
      { name: "Fries (L)", price: 90, stock: 50, image: "https://images.unsplash.com/photo-1576107232684-1279f390859f?w=500&q=80" },
      { name: "Coke", price: 60, stock: 100, image: "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&q=80" },
      { name: "Spicy Wrap", price: 120, stock: 5, image: "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=500&q=80" },
      { name: "Ice Cream", price: 50, stock: 0, image: "https://upload.wikimedia.org/wikipedia/commons/d/da/Strawberry_ice_cream_cone_%285076899310%29.jpg" }
    ]);
  }
  if ((await User.countDocuments()) === 0) {
    await User.create({ username: "admin", password: "123", role: "admin" });
    await User.create({ username: "chef", password: "123", role: "staff" });
  }
  if ((await Setting.countDocuments()) === 0) {
    await Setting.create({ key: 'location', value: 'Mahalaxmi Saat Rasta' });
  }
}

app.get('/api/admin/stats', async (req, res) => {
  try {
    const revenueAgg = await Order.aggregate([{ $group: { _id: null, total: { $sum: "$total" } } }]);
    const revenue = revenueAgg.length > 0 ? revenueAgg[0].total : 0;
    const totalOrders = await Order.countDocuments();
    const paymentStats = await Order.aggregate([{ $group: { _id: "$paymentMethod", count: { $sum: 1 }, total: { $sum: "$total" } } }]);
    const recentOrders = await Order.find().sort({ createdAt: -1 }).limit(10);
    res.json({ revenue, totalOrders, paymentStats, recentOrders });
  } catch (err) {
    res.status(500).json({ error: "Stats Error" });
  }
});

app.get('/api/products', async (req, res) => res.json(await Product.find()));

app.put('/api/products/:id/stock', async (req, res) => {
  const { stock } = req.body;
  await Product.findByIdAndUpdate(req.params.id, { stock });
  res.json({ success: true });
});

app.post('/api/orders', async (req, res) => {
  const { items, total, paymentMethod, location } = req.body;
  const orderId = Math.floor(1000 + Math.random() * 9000).toString();
  for (let item of items) {
    await Product.findByIdAndUpdate(item._id, { $inc: { stock: -1 } });
  }
  await new Order({ orderId, items, total, paymentMethod, location }).save();
  res.json({ orderId });
});

app.get('/api/orders/active', async (req, res) => {
  const orders = await Order.find({ status: { $ne: 'Completed' } });
  res.json(orders);
});

app.put('/api/orders/:id/:status', async (req, res) => {
  const { id, status } = req.params; 
  const newStatus = status === 'ready' ? 'Ready' : 'Completed';
  await Order.findOneAndUpdate({ orderId: id }, { status: newStatus });
  res.json({ success: true });
});

// Shift Reset Route
app.delete('/api/orders/reset', async (req, res) => {
  try {
    await Order.deleteMany({});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Reset Failed" });
  }
});

// UPDATED LOGIN ROUTE: Only checks username and password, lets DB determine the role
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username, password });
  
  if (user) res.json({ success: true, role: user.role });
  else res.json({ success: false });
});

app.post('/api/register', async (req, res) => {
  try { await new User(req.body).save(); res.json({ success: true }); }
  catch(e) { res.json({ success: false }); }
});

app.get('/api/settings/location', async (req, res) => {
  const loc = await Setting.findOne({ key: 'location' });
  res.json({ location: loc ? loc.value : 'Main Branch' });
});

app.put('/api/settings/location', async (req, res) => {
  await Setting.findOneAndUpdate({ key: 'location' }, { value: req.body.location }, { upsert: true });
  res.json({ success: true });
});

app.listen(5000, () => console.log("🚀 Server running on Port 5000"));