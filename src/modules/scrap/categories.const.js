const SCRAP_CATEGORIES = [
  { id: 1, code: 'PAPER', name: 'Paper & Newspapers', description: 'Old newspapers, books, cartons', image: 'imageling', theme_color: '#0284C7' },
  { id: 2, code: 'CARDBOARD', name: 'Cardboard & Cartons', description: 'Corrugated boxes, packaging cartons', image: 'imageling', theme_color: '#D97706' },
  { id: 3, code: 'IRON_STEEL', name: 'Iron & Steel Scraps', description: 'Rods, grills, sheets, MS scrap', image: 'imageling', theme_color: '#475569' },
  { id: 4, code: 'METALS', name: 'Copper, Brass & Aluminium', description: 'Wires, utensils, pipes, motors', image: 'imageling', theme_color: '#EA580C' },
  { id: 5, code: 'PLASTIC', name: 'Plastic Bottles & Items', description: 'Water bottles, HDPE containers, buckets', image: 'imageling', theme_color: '#16A34A' },
  { id: 6, code: 'E_WASTE', name: 'E-Waste & Electronics', description: 'Laptops, cables, batteries, PCBs', image: 'imageling', theme_color: '#7C3AED' },
  { id: 7, code: 'RUBBER', name: 'Rubber & Tyres', description: 'Bicycle/car tyres, tubes, rubber mats', image: 'imageling', theme_color: '#1E293B' },
  { id: 8, code: 'MIXED', name: 'Mixed Household Scrap', description: 'Combined household clutter', image: 'imageling', theme_color: '#0F766E' },
];

/* weight_ranges / pickup_types / time_slots now live in scrap_pickup_slots (DB, admin-managed).
   date_options stays const (date logic: Today / Tomorrow / Day After Tomorrow). */
const PICKUP_SLOTS = {
  date_options: ['Today', 'Tomorrow', 'Day After Tomorrow'],
};

const SCRAP_STATUSES = [
  'REQUEST_PLACED', 'BUYER_ASSIGNED', 'OUT_FOR_PICKUP',
  'WEIGHING_COMPLETED', 'PAYMENT_COMPLETED', 'CANCELLED',
];

module.exports = { SCRAP_CATEGORIES, PICKUP_SLOTS, SCRAP_STATUSES };
