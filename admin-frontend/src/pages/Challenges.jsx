import React, { useEffect, useState } from "react";
import {
  MdAdd,
  MdClose,
  MdDelete,
  MdEdit,
  MdEmojiEvents,
  MdRefresh,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import { getCurrentAdminUser, hasPermission } from "../utils/rbac";
import "../styles/Challenges.css";

const METRIC_OPTIONS = [
  { value: "distance_km", label: "Distance (km)" },
  { value: "workouts", label: "Workouts" },
  { value: "minutes", label: "Active Minutes" },
  { value: "steps", label: "Steps" },
];

const toDateInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

const EMPTY_FORM = {
  title: "",
  sport: "Running",
  description: "",
  metricType: "distance_km",
  targetValue: 50,
  startDate: toDateInput(new Date()),
  endDate: toDateInput(new Date(Date.now() + 30 * 86400000)),
  rewardPoints: 200,
  badgeName: "",
  isActive: true,
  bannerImage: "",
};

const Challenges = () => {
  const currentUser = getCurrentAdminUser();
  const canCreate = hasPermission(currentUser, "categories", "create");
  const canEdit = hasPermission(currentUser, "categories", "edit");
  const canDelete = hasPermission(currentUser, "categories", "delete");

  const [challenges, setChallenges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [bannerFile, setBannerFile] = useState(null);

  const resolveImageUrl = (image) => {
    if (!image) return "";
    if (image.startsWith("http") || image.startsWith("blob:")) return image;
    const base = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");
    return `${base}/${image.replace(/^\/+/, "")}`;
  };

  const fetchChallenges = async () => {
    try {
      setLoading(true);
      const res = await api.get("/challenges/admin/all");
      setChallenges(res.data?.challenges || []);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load challenges");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChallenges();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setBannerFile(null);
    setModalOpen(true);
  };

  const openEditModal = (ch) => {
    setEditingId(ch._id);
    setForm({
      title: ch.title || "",
      sport: ch.sport || "Running",
      description: ch.description || "",
      metricType: ch.metricType || "distance_km",
      targetValue: Number(ch.targetValue || 1),
      startDate: toDateInput(ch.startDate),
      endDate: toDateInput(ch.endDate),
      rewardPoints: Number(ch.rewardPoints ?? 100),
      badgeName: ch.badgeName || "",
      isActive: ch.isActive !== false,
      bannerImage: ch.bannerImage || "",
    });
    setBannerFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.sport.trim()) {
      toast.error("Title and sport are required");
      return;
    }

    try {
      setSaving(true);
      const payload = new FormData();
      payload.append("title", form.title.trim());
      payload.append("sport", form.sport.trim());
      payload.append("description", form.description.trim());
      payload.append("metricType", form.metricType);
      payload.append("targetValue", String(Number(form.targetValue || 1)));
      payload.append("startDate", new Date(form.startDate).toISOString());
      payload.append(
        "endDate",
        new Date(`${form.endDate}T23:59:59`).toISOString()
      );
      payload.append("rewardPoints", String(Number(form.rewardPoints || 0)));
      payload.append("badgeName", form.badgeName.trim());
      payload.append("isActive", String(Boolean(form.isActive)));

      if (bannerFile) {
        payload.append("bannerImage", bannerFile);
      } else {
        payload.append("bannerImage", form.bannerImage || "");
      }

      if (editingId) {
        await api.put(`/challenges/${editingId}`, payload);
        toast.success("Challenge updated");
      } else {
        await api.post("/challenges", payload);
        toast.success("Challenge created");
      }

      setModalOpen(false);
      fetchChallenges();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to save challenge");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ch) => {
    if (!window.confirm(`Delete challenge "${ch.title}"?`)) return;
    try {
      await api.delete(`/challenges/${ch._id}`);
      toast.success("Challenge deleted");
      fetchChallenges();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete challenge");
    }
  };

  return (
    <div className="admin-challenges-page">
      <div className="admin-challenges-header">
        <div>
          <h1>
            <MdEmojiEvents /> Sports Challenges
          </h1>
          <p>
            Create fitness challenges, configure targets, and reward loyalty
            points & badges to finishers.
          </p>
        </div>

        <div className="admin-challenges-actions">
          <button
            type="button"
            className="ch-btn"
            onClick={fetchChallenges}
            disabled={loading}
          >
            <MdRefresh /> Refresh
          </button>
          {canCreate && (
            <button
              type="button"
              className="ch-btn ch-btn--primary"
              onClick={openCreateModal}
            >
              <MdAdd /> Create Challenge
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="ch-empty">Loading challenges...</div>
      ) : challenges.length === 0 ? (
        <div className="ch-empty">
          No sports challenges yet. Click "Create Challenge" to launch one.
        </div>
      ) : (
        <div className="ch-grid">
          {challenges.map((ch) => (
            <div key={ch._id} className="ch-card">
              <div className="ch-card-banner">
                {ch.bannerImage ? (
                  <img
                    src={resolveImageUrl(ch.bannerImage)}
                    alt={ch.title}
                  />
                ) : (
                  <span>{ch.sport}</span>
                )}
                <span className={`ch-status-pill ${ch.status}`}>
                  {ch.status}
                </span>
              </div>

              <div className="ch-card-body">
                <div className="ch-sport-tag">{ch.sport}</div>
                <h3>{ch.title}</h3>
                <p>{ch.description || "No description"}</p>

                <div className="ch-stats-row">
                  <span>
                    Goal: <strong>{ch.targetValue}</strong>{" "}
                    {METRIC_OPTIONS.find((m) => m.value === ch.metricType)?.label ||
                      ch.metricType}
                  </span>
                  <span>
                    Reward: <strong>+{ch.rewardPoints} pts</strong>
                  </span>
                </div>

                <div className="ch-stats-row">
                  <span>{ch.participantCount || 0} joined</span>
                  <span>{ch.completionCount || 0} completed</span>
                </div>

                <div className="ch-card-footer">
                  {canEdit && (
                    <button
                      type="button"
                      className="ch-btn"
                      onClick={() => openEditModal(ch)}
                    >
                      <MdEdit /> Edit
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      className="ch-btn ch-btn--danger"
                      onClick={() => handleDelete(ch)}
                    >
                      <MdDelete /> Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="ch-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div
            className="ch-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ch-modal-header">
              <h2>{editingId ? "Edit Challenge" : "Create Challenge"}</h2>
              <button
                type="button"
                className="ch-modal-close"
                onClick={() => setModalOpen(false)}
              >
                <MdClose />
              </button>
            </div>

            <form className="ch-modal-form" onSubmit={handleSave}>
              <div className="ch-form-row">
                <label>
                  <span>Title *</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. December 50K Run"
                    value={form.title}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>Sport *</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Running, Cycling, Swimming"
                    value={form.sport}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sport: e.target.value }))
                    }
                  />
                </label>
              </div>

              <label>
                <span>Description</span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                />
              </label>

              <div className="ch-form-row">
                <label>
                  <span>Metric Type</span>
                  <select
                    value={form.metricType}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, metricType: e.target.value }))
                    }
                  >
                    {METRIC_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Target Value *</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.targetValue}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        targetValue: Number(e.target.value || 1),
                      }))
                    }
                  />
                </label>
              </div>

              <div className="ch-form-row">
                <label>
                  <span>Start Date *</span>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, startDate: e.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>End Date *</span>
                  <input
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, endDate: e.target.value }))
                    }
                  />
                </label>
              </div>

              <div className="ch-form-row">
                <label>
                  <span>Reward Loyalty Points</span>
                  <input
                    type="number"
                    min={0}
                    value={form.rewardPoints}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        rewardPoints: Number(e.target.value || 0),
                      }))
                    }
                  />
                </label>
                <label>
                  <span>Finisher Badge Name</span>
                  <input
                    type="text"
                    placeholder="e.g. 50K Finisher"
                    value={form.badgeName}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, badgeName: e.target.value }))
                    }
                  />
                </label>
              </div>

              <label>
                <span>Banner Image</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                />
              </label>

              <label className="ch-checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(form.isActive)}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                />
                <span>Active</span>
              </label>

              <div className="ch-modal-footer">
                <button
                  type="button"
                  className="ch-btn"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ch-btn ch-btn--primary"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Challenge"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Challenges;
