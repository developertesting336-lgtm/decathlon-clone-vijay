import React, { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "react-hot-toast";
import { MdUploadFile, MdRefresh, MdDelete, MdCheckCircle, MdCancel } from "react-icons/md";
import api from "../api/axios";

const POLICY_CATEGORIES = [
  "Return and Refund Policy",
  "Exchange Policy",
  "Shipping and Delivery Policy",
  "Order Cancellation Policy",
  "Warranty Policy",
  "Payment Policy",
  "Privacy Policy",
  "Terms and Conditions",
];

const PolicyDocumentsPanel = () => {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [reindexingId, setReindexingId] = useState(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(POLICY_CATEGORIES[0]);
  const [file, setFile] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const fileInputRef = useRef(null);

  const fetchPolicies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/policies");
      if (res.data?.success) {
        setPolicies(res.data.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch policy documents:", err);
      toast.error(err.response?.data?.message || "Failed to load policy documents");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please select a PDF, DOCX, or TXT file.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", category);
    if (title.trim()) formData.append("title", title.trim());
    formData.append("replaceExisting", String(replaceExisting));

    setUploading(true);
    try {
      const res = await api.post("/policies/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data?.success) {
        toast.success(res.data.message || "Policy document indexed!");
        setTitle("");
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setReplaceExisting(false);
        fetchPolicies();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to upload policy document");
    } finally {
      setUploading(false);
    }
  };

  const handleReindex = async (id = null) => {
    setReindexingId(id || "all");
    try {
      const res = await api.post("/policies/reindex", id ? { id } : {});
      if (res.data?.success) {
        toast.success(res.data.message || "Re-indexing complete");
        fetchPolicies();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Re-indexing failed");
    } finally {
      setReindexingId(null);
    }
  };

  const handleDelete = async (id, docTitle) => {
    if (!window.confirm(`Delete "${docTitle}" and its vector embeddings from Pinecone?`)) {
      return;
    }
    try {
      const res = await api.delete(`/policies/${id}`);
      if (res.data?.success) {
        toast.success("Policy document deleted");
        fetchPolicies();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete policy document");
    }
  };

  return (
    <div style={{ marginTop: "20px" }}>
      <form
        onSubmit={handleUpload}
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: "10px",
          padding: "20px",
          marginBottom: "20px",
        }}
      >
        <h3 style={{ marginTop: 0, marginBottom: "14px" }}>
          Upload & Index Policy Document (PDF, DOCX, TXT)
        </h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "12px",
            marginBottom: "12px",
          }}
        >
          <div>
            <label style={{ display: "block", fontWeight: 600, marginBottom: "6px" }}>
              Policy Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            >
              {POLICY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontWeight: 600, marginBottom: "6px" }}>
              Document Title (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g., Decathlon Return Policy 2026"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontWeight: 600, marginBottom: "6px" }}>
              Policy File (.pdf, .docx, .txt) *
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              style={{ width: "100%", padding: "6px 0" }}
            />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            <span>Replace existing policy with same title/content</span>
          </label>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              className="refresh-ai-btn"
              onClick={() => handleReindex(null)}
              disabled={reindexingId !== null || policies.length === 0}
            >
              <MdRefresh /> {reindexingId === "all" ? "Re-indexing..." : "Re-index All"}
            </button>
            <button type="submit" className="add-ai-btn" disabled={uploading}>
              <MdUploadFile /> {uploading ? "Indexing..." : "Upload & Index"}
            </button>
          </div>
        </div>
      </form>

      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
              <th style={{ padding: "12px 14px" }}>Title</th>
              <th style={{ padding: "12px 14px" }}>Category</th>
              <th style={{ padding: "12px 14px" }}>File</th>
              <th style={{ padding: "12px 14px" }}>Chunks</th>
              <th style={{ padding: "12px 14px" }}>Version</th>
              <th style={{ padding: "12px 14px" }}>Status</th>
              <th style={{ padding: "12px 14px" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ padding: "20px", textAlign: "center" }}>
                  Loading policy documents...
                </td>
              </tr>
            ) : policies.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>
                  No policy documents uploaded yet.
                </td>
              </tr>
            ) : (
              policies.map((doc) => (
                <tr key={doc._id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "12px 14px", fontWeight: 600 }}>{doc.title}</td>
                  <td style={{ padding: "12px 14px" }}>{doc.category}</td>
                  <td style={{ padding: "12px 14px", fontSize: "13px", color: "#475569" }}>{doc.fileName}</td>
                  <td style={{ padding: "12px 14px" }}>{doc.chunkCount || 0}</td>
                  <td style={{ padding: "12px 14px" }}>v{doc.version || 1}</td>
                  <td style={{ padding: "12px 14px" }}>
                    {doc.status === "indexed" ? (
                      <span style={{ color: "#15803d", display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 600 }}>
                        <MdCheckCircle /> Indexed
                      </span>
                    ) : (
                      <span style={{ color: "#b91c1c", display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 600 }} title={doc.errorMessage}>
                        <MdCancel /> {doc.status}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: "12px 14px", display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="refresh-ai-btn"
                      onClick={() => handleReindex(doc._id)}
                      disabled={reindexingId === doc._id}
                      title="Re-index in Pinecone"
                    >
                      <MdRefresh />
                    </button>
                    <button
                      type="button"
                      className="delete-btn"
                      onClick={() => handleDelete(doc._id, doc.title)}
                      title="Delete Policy"
                    >
                      <MdDelete />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PolicyDocumentsPanel;
