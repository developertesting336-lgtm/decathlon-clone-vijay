import api from "../api/axios";

/**
 * Download the PDF invoice for an order and trigger a browser file save.
 */
export const downloadOrderInvoice = async (orderId) => {
  if (!orderId) {
    throw new Error("Order ID is required");
  }

  const response = await api.get(`/orders/${orderId}/invoice`, {
    responseType: "blob",
  });

  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);

  const disposition = response.headers?.["content-disposition"] || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const shortId = String(orderId).slice(-8).toUpperCase();
  const filename = match?.[1] || `invoice-${shortId}.pdf`;

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
