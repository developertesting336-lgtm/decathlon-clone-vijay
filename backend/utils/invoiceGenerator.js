import PDFDocument from "pdfkit";

const formatCurrency = (amount) => {
  const num = Number(amount || 0);
  return `Rs. ${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (dateValue) => {
  if (!dateValue) return "N/A";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatLabel = (value) => {
  if (!value) return "N/A";
  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

/**
 * Generate a PDF tax invoice buffer for a given order document.
 * Uses standard PDFKit Helvetica fonts with ASCII-safe currency formatting.
 */
export const generateInvoicePdf = (order) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: "A4", margin: 48 });
      const chunks = [];

      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const left = doc.page.margins.left;
      const right = doc.page.width - doc.page.margins.right;

      const orderIdStr = String(order._id || "");
      const shortOrderId = orderIdStr.slice(-8).toUpperCase();
      const invoiceNumber = `INV-${shortOrderId}`;
      const addr = order.shippingAddress || {};
      const customerName =
        [addr.firstName, addr.lastName].filter(Boolean).join(" ").trim() ||
        order.user?.name ||
        "Customer";

      // Header Banner
      doc.rect(left, 42, pageWidth, 64).fill("#0082c3");
      doc
        .fillColor("#ffffff")
        .font("Helvetica-Bold")
        .fontSize(20)
        .text("DECATHLON CLONE", left + 18, 56);
      doc
        .font("Helvetica")
        .fontSize(10)
        .text("TAX INVOICE / ORDER RECEIPT", left + 18, 82);

      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(`Invoice #: ${invoiceNumber}`, right - 200, 58, {
          width: 184,
          align: "right",
        });
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .text(`Date: ${formatDate(order.createdAt)}`, right - 200, 76, {
          width: 184,
          align: "right",
        });

      let y = 124;

      // Order & Billing Info Columns
      const colWidth = (pageWidth - 20) / 2;

      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(10.5)
        .text("Billed & Shipped To", left, y);
      doc.text("Order & Payment Details", left + colWidth + 20, y);

      y += 16;
      doc.font("Helvetica").fontSize(9.5).fillColor("#334155");

      const addressLines = [
        customerName,
        [addr.houseBuilding, addr.streetLocality].filter(Boolean).join(", "),
        addr.landmark ? `Landmark: ${addr.landmark}` : "",
        [addr.cityState, addr.pincode].filter(Boolean).join(" - "),
        addr.mobile ? `Phone: ${addr.mobile}` : "",
        order.user?.email ? `Email: ${order.user.email}` : "",
      ].filter(Boolean);

      const metaLines = [
        `Order ID: #${shortOrderId}`,
        `Order Status: ${formatLabel(order.orderStatus)}`,
        `Payment Method: ${order.paymentMethod || "COD"}`,
        `Payment Status: ${formatLabel(order.paymentStatus)}`,
        `Delivery Option: ${
          order.deliveryOption === "pickup" ? "Store Pickup" : "Standard Delivery"
        }`,
        order.trackingNumber ? `Tracking #: ${order.trackingNumber}` : "",
      ].filter(Boolean);

      const leftStartY = y;
      addressLines.forEach((line) => {
        doc.text(line, left, y, { width: colWidth });
        y = doc.y + 2;
      });
      const leftEndY = y;

      let rightY = leftStartY;
      metaLines.forEach((line) => {
        doc.text(line, left + colWidth + 20, rightY, { width: colWidth });
        rightY = doc.y + 2;
      });

      y = Math.max(leftEndY, rightY) + 16;

      // Divider
      doc
        .moveTo(left, y)
        .lineTo(right, y)
        .strokeColor("#cbd5e1")
        .lineWidth(1)
        .stroke();
      y += 14;

      // Items Table Header
      const colItemX = left + 8;
      const colQtyX = left + pageWidth * 0.56;
      const colPriceX = left + pageWidth * 0.68;
      const colTotalX = left + pageWidth * 0.83;

      const drawTableHeader = (topY) => {
        doc.rect(left, topY, pageWidth, 24).fill("#f1f5f9");
        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(9.5);
        doc.text("Item", colItemX, topY + 7, { width: pageWidth * 0.52 });
        doc.text("Qty", colQtyX, topY + 7, { width: 40, align: "right" });
        doc.text("Unit Price", colPriceX, topY + 7, { width: 70, align: "right" });
        doc.text("Total", colTotalX, topY + 7, { width: 78, align: "right" });
        return topY + 30;
      };

      y = drawTableHeader(y);

      const items = Array.isArray(order.orderItems) ? order.orderItems : [];
      items.forEach((item, index) => {
        const variantParts = [];
        if (item.size) variantParts.push(`Size: ${item.size}`);
        if (item.color) variantParts.push(`Color: ${item.color}`);
        const variantText = variantParts.join(" | ");

        const itemTitle = item.name || "Product";
        const rowHeight = variantText ? 34 : 22;

        if (y + rowHeight > doc.page.height - 140) {
          doc.addPage();
          y = drawTableHeader(48);
        }

        if (index % 2 === 1) {
          doc.rect(left, y - 4, pageWidth, rowHeight).fill("#f8fafc");
        }

        doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(9.5);
        doc.text(itemTitle, colItemX, y, {
          width: pageWidth * 0.52,
          ellipsis: true,
        });

        if (variantText) {
          doc
            .fillColor("#64748b")
            .font("Helvetica")
            .fontSize(8.5)
            .text(variantText, colItemX, y + 12, { width: pageWidth * 0.52 });
        }

        const qty = Number(item.quantity || 1);
        const unitPrice = Number(item.price || 0);
        const lineTotal = unitPrice * qty;

        doc.fillColor("#334155").font("Helvetica").fontSize(9.5);
        doc.text(String(qty), colQtyX, y, { width: 40, align: "right" });
        doc.text(formatCurrency(unitPrice), colPriceX, y, {
          width: 70,
          align: "right",
        });
        doc.font("Helvetica-Bold").fillColor("#0f172a");
        doc.text(formatCurrency(lineTotal), colTotalX, y, {
          width: 78,
          align: "right",
        });

        y += rowHeight;
      });

      y += 8;
      doc
        .moveTo(left, y)
        .lineTo(right, y)
        .strokeColor("#cbd5e1")
        .lineWidth(1)
        .stroke();
      y += 14;

      // Summary Box
      if (y + 120 > doc.page.height - 60) {
        doc.addPage();
        y = 48;
      }

      const summaryLabelX = left + pageWidth * 0.52;
      const summaryValX = left + pageWidth * 0.76;
      const summaryValWidth = pageWidth * 0.24 - 4;

      const subtotal = Number(order.subtotal ?? order.totalAmount ?? 0);
      const deliveryCharge = Number(order.deliveryCharge || 0);
      const discount = Number(order.discount || order.couponDiscount || 0);
      const totalAmount = Number(order.totalAmount || 0);

      const drawSummaryRow = (label, value, isBold = false, color = "#334155") => {
        doc
          .fillColor(color)
          .font(isBold ? "Helvetica-Bold" : "Helvetica")
          .fontSize(isBold ? 11 : 9.5);
        doc.text(label, summaryLabelX, y, { width: 130 });
        doc.text(value, summaryValX, y, {
          width: summaryValWidth,
          align: "right",
        });
        y += isBold ? 22 : 17;
      };

      drawSummaryRow("Subtotal:", formatCurrency(subtotal));
      drawSummaryRow(
        "Delivery Fee:",
        deliveryCharge > 0 ? formatCurrency(deliveryCharge) : "FREE",
      );
      if (discount > 0) {
        const couponLabel = order.couponCode
          ? `Discount (${order.couponCode}):`
          : "Discount:";
        drawSummaryRow(couponLabel, `- ${formatCurrency(discount)}`, false, "#16a34a");
      }
      const giftCardDiscount = Number(order.giftCardDiscount || 0);
      if (giftCardDiscount > 0) {
        const gcLabel = order.giftCardCode
          ? `Gift Card (${order.giftCardCode}):`
          : "Gift Card:";
        drawSummaryRow(gcLabel, `- ${formatCurrency(giftCardDiscount)}`, false, "#0082c3");
      }
      const walletUsed = Number(order.walletAmountUsed || 0);
      if (walletUsed > 0) {
        drawSummaryRow("Decathlon Wallet:", `- ${formatCurrency(walletUsed)}`, false, "#0082c3");
      }

      doc
        .moveTo(summaryLabelX, y - 2)
        .lineTo(right, y - 2)
        .strokeColor("#94a3b8")
        .lineWidth(1)
        .stroke();
      y += 6;

      drawSummaryRow("Total Amount:", formatCurrency(totalAmount), true, "#0082c3");

      // Footer
      const footerY = doc.page.height - 64;
      doc
        .moveTo(left, footerY - 10)
        .lineTo(right, footerY - 10)
        .strokeColor("#e2e8f0")
        .lineWidth(0.75)
        .stroke();
      doc
        .fillColor("#64748b")
        .font("Helvetica")
        .fontSize(8.5)
        .text(
          "Thank you for shopping with Decathlon Clone! This is a computer-generated invoice and does not require a physical signature.",
          left,
          footerY,
          { width: pageWidth, align: "center" },
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};
