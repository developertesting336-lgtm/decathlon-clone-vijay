import express from "express";
import {
  getCategories,
  getAllCategoriesAdmin,
  getCategoryById,
  getFaqsByCategory,
  createCategory,
  updateCategory,
  updateCategoryStatus,
  deleteCategory,
  getFaqs,
  getFaqById,
  createFaq,
  updateFaq,
  updateFaqStatus,
  deleteFaq,
  searchFaqs,
} from "../controllers/supportController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import {
  getAdminTickets,
  getAdminTicketById,
  getAdminTicketStats,
  updateTicketStatus,
  updateTicketPriority,
  respondToTicket,
} from "../controllers/supportTicketController.js";

const router = express.Router();

/*
==================================================
PUBLIC SUPPORT ROUTES
==================================================
*/

// GET /api/support/categories - Get all active categories with FAQ counts
router.get("/categories", getCategories);

// GET /api/support/categories/admin - Admin: Get all categories (active & inactive)
router.get("/categories/admin", authMiddleware, requirePermission("support", "view"), getAllCategoriesAdmin);

// GET /api/support/categories/:categoryId - Get category and its active FAQs by ID
router.get("/categories/:categoryId", getCategoryById);

// GET /api/support/faqs/category/:categoryId - Get active FAQs for a specific category ID
router.get("/faqs/category/:categoryId", getFaqsByCategory);

// GET /api/support/search?q=refund - Search FAQs by query
router.get("/search", searchFaqs);

// GET /api/support/faqs - Get FAQs with optional filters (category, status, search, pagination)
router.get("/faqs", getFaqs);

// GET /api/support/faqs/:faqId - Get single FAQ by ID
router.get("/faqs/:faqId", getFaqById);

/*
==================================================
ADMIN PROTECTED SUPPORT ROUTES
==================================================
*/

// Category Management
router.post("/categories", authMiddleware, requirePermission("support", "manage"), createCategory);
router.put("/categories/:categoryId", authMiddleware, requirePermission("support", "manage"), updateCategory);
router.patch("/categories/:categoryId/status", authMiddleware, requirePermission("support", "manage"), updateCategoryStatus);
router.delete("/categories/:categoryId", authMiddleware, requirePermission("support", "manage"), deleteCategory);

// FAQ Management
router.post("/faqs", authMiddleware, requirePermission("support", "manage"), createFaq);
router.put("/faqs/:faqId", authMiddleware, requirePermission("support", "manage"), updateFaq);
router.patch("/faqs/:faqId/status", authMiddleware, requirePermission("support", "manage"), updateFaqStatus);
router.delete("/faqs/:faqId", authMiddleware, requirePermission("support", "manage"), deleteFaq);

/*
==================================================
ADMIN SUPPORT TICKET ROUTES
Mounted at: /api/support/admin/tickets
==================================================
*/
router.get("/admin/tickets", authMiddleware, requirePermission("support", "view"), getAdminTickets);
router.get("/admin/tickets/stats", authMiddleware, requirePermission("support", "view"), getAdminTicketStats);
router.get("/admin/tickets/:ticketId", authMiddleware, requirePermission("support", "view"), getAdminTicketById);
router.patch("/admin/tickets/:ticketId/status", authMiddleware, requirePermission("support", "manage"), updateTicketStatus);
router.patch("/admin/tickets/:ticketId/priority", authMiddleware, requirePermission("support", "manage"), updateTicketPriority);
router.patch("/admin/tickets/:ticketId/respond", authMiddleware, requirePermission("support", "reply"), respondToTicket);

export default router;
