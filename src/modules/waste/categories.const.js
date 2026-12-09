// Waste disposal categories - public contract (stable IDs for mobile app)
const WASTE_CATEGORIES = [
  {
    id: 1,
    code: 'HOSPITAL_BIO',
    name: 'Hospital & Bio-Medical Waste',
    subtitle: 'Needles, bandages, medicines and clinical waste',
    theme_color: '#DC2626',
    image_url: 'https://images.unsplash.com/photo-1584515933487-779824d29309?w=700&auto=format&fit=crop&q=80',
  },
  {
    id: 2,
    code: 'E_WASTE',
    name: 'E-Waste',
    subtitle: 'Laptops, phones, batteries, cables and electronics',
    theme_color: '#7C3AED',
    image_url: 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?w=700&auto=format&fit=crop&q=80',
  },
  {
    id: 3,
    code: 'CONSTRUCTION',
    name: 'Construction Waste',
    subtitle: 'Debris, bricks, cement, wood and renovation rubble',
    theme_color: '#F59E0B',
    image_url: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=700&auto=format&fit=crop&q=80',
  },
  {
    id: 4,
    code: 'HAZARDOUS',
    name: 'Hazardous Waste',
    subtitle: 'Paints, chemicals, solvents and toxic materials',
    theme_color: '#EA580C',
    image_url: 'https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?w=700&auto=format&fit=crop&q=80',
  },
  {
    id: 5,
    code: 'TEXTILE',
    name: 'Textile Waste',
    subtitle: 'Old clothes, fabrics, curtains and rags',
    theme_color: '#EC4899',
    image_url: 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=700&auto=format&fit=crop&q=80',
  },
  {
    id: 6,
    code: 'ORGANIC',
    name: 'Organic Waste',
    subtitle: 'Food scraps, garden trimmings and biodegradable waste',
    theme_color: '#16A34A',
    image_url: 'https://images.unsplash.com/photo-1595278069441-2cf29f8005a4?w=700&auto=format&fit=crop&q=80',
  },
  {
    id: 7,
    code: 'GENERAL',
    name: 'Other General Waste',
    subtitle: 'Mixed household and commercial general waste',
    theme_color: '#0F766E',
    image_url: 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=700&auto=format&fit=crop&q=80',
  },
];

const WASTE_STATUSES = [
  'REQUESTED', 'ASSIGNED', 'ESTIMATED', 'SCHEDULED',
  'ADVANCE_SUBMITTED', 'ADVANCE_CONFIRMED', 'COMPLETED', 'CANCELLED',
];

const STATUS_LABELS = {
  REQUESTED: 'Request Placed',
  ASSIGNED: 'Vendor Assigned',
  ESTIMATED: 'Estimation Provided',
  SCHEDULED: 'Pickup Scheduled',
  ADVANCE_SUBMITTED: 'Advance Payment Submitted',
  ADVANCE_CONFIRMED: 'Advance Payment Confirmed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const byId = (id) => WASTE_CATEGORIES.find((c) => c.id === Number(id)) || null;

module.exports = { WASTE_CATEGORIES, WASTE_STATUSES, STATUS_LABELS, byId };
