import React, { useEffect, useMemo, useState } from "react";
import { MdCardGiftcard, MdSave, MdSearch } from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import "../styles/Referrals.css";

const Referrals = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [kpis, setKpis] = useState({
    totalReferrals: 0,
    rewardedCount: 0,
    pendingCount: 0,
    totalRewardsIssued: 0,
  });
  const [referrals, setReferrals] = useState([]);
  const [settings, setSettings] = useState({
    isEnabled: true,
    referrerRewardAmount: 200,
    refereeRewardAmount: 100,
    minQualifyingOrderAmount: 999,
    maxRewardsPerReferrer: 25,
    rewardTriggerStatus: "delivered",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await api.get("/referrals/admin");
      if (res.data?.settings) {
        setSettings({
          isEnabled: Boolean(res.data.settings.isEnabled),
          referrerRewardAmount: res.data.settings.referrerRewardAmount ?? 200,
          refereeRewardAmount: res.data.settings.refereeRewardAmount ?? 100,
          minQualifyingOrderAmount:
            res.data.settings.minQualifyingOrderAmount ?? 999,
          maxRewardsPerReferrer: res.data.settings.maxRewardsPerReferrer ?? 25,
          rewardTriggerStatus:
            res.data.settings.rewardTriggerStatus || "delivered",
        });
      }
      if (res.data?.kpis) setKpis(res.data.kpis);
      setReferrals(res.data?.referrals || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load referrals");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.put("/referrals/admin/settings", {
        isEnabled: Boolean(settings.isEnabled),
        referrerRewardAmount: Number(settings.referrerRewardAmount || 0),
        refereeRewardAmount: Number(settings.refereeRewardAmount || 0),
        minQualifyingOrderAmount: Number(settings.minQualifyingOrderAmount || 0),
        maxRewardsPerReferrer: Number(settings.maxRewardsPerReferrer || 25),
        rewardTriggerStatus: settings.rewardTriggerStatus,
      });
      toast.success("Referral settings saved");
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const filteredReferrals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return referrals;
    return referrals.filter(
      (r) =>
        (r.referrer?.name || "").toLowerCase().includes(q) ||
        (r.referrer?.email || "").toLowerCase().includes(q) ||
        (r.referee?.name || "").toLowerCase().includes(q) ||
        (r.referee?.email || "").toLowerCase().includes(q) ||
        (r.referralCodeUsed || "").toLowerCase().includes(q) ||
        (r.status || "").toLowerCase().includes(q),
    );
  }, [referrals, searchQuery]);

  return (
    <div className="referrals-admin-page">
      <div className="referrals-admin-header">
        <div>
          <h1>
            <MdCardGiftcard /> Referral Program
          </h1>
          <p>Configure referral rewards and track friend invitations</p>
        </div>
      </div>

      <div className="referrals-kpi-grid">
        <div className="referrals-kpi-card">
          <span>Total Referrals</span>
          <strong>{kpis.totalReferrals}</strong>
        </div>
        <div className="referrals-kpi-card">
          <span>Pending First Order</span>
          <strong>{kpis.pendingCount}</strong>
        </div>
        <div className="referrals-kpi-card">
          <span>Rewarded</span>
          <strong>{kpis.rewardedCount}</strong>
        </div>
        <div className="referrals-kpi-card">
          <span>Total Rewards Issued</span>
          <strong>
            ₹{Number(kpis.totalRewardsIssued || 0).toLocaleString("en-IN")}
          </strong>
        </div>
      </div>

      <form className="referrals-settings-card" onSubmit={handleSaveSettings}>
        <div className="referrals-settings-top">
          <h2>Program Configuration</h2>
          <label className="referrals-toggle">
            <input
              type="checkbox"
              checked={settings.isEnabled}
              onChange={(e) =>
                setSettings({ ...settings, isEnabled: e.target.checked })
              }
            />
            <span>{settings.isEnabled ? "Program Enabled" : "Program Paused"}</span>
          </label>
        </div>

        <div className="referrals-settings-grid">
          <div className="referrals-field">
            <label>Referrer Reward (₹)</label>
            <input
              type="number"
              min="0"
              value={settings.referrerRewardAmount}
              onChange={(e) =>
                setSettings({ ...settings, referrerRewardAmount: e.target.value })
              }
            />
          </div>

          <div className="referrals-field">
            <label>Referee Welcome Bonus (₹)</label>
            <input
              type="number"
              min="0"
              value={settings.refereeRewardAmount}
              onChange={(e) =>
                setSettings({ ...settings, refereeRewardAmount: e.target.value })
              }
            />
          </div>

          <div className="referrals-field">
            <label>Min Qualifying Order (₹)</label>
            <input
              type="number"
              min="0"
              value={settings.minQualifyingOrderAmount}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  minQualifyingOrderAmount: e.target.value,
                })
              }
            />
          </div>

          <div className="referrals-field">
            <label>Max Rewards / Referrer</label>
            <input
              type="number"
              min="1"
              value={settings.maxRewardsPerReferrer}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxRewardsPerReferrer: e.target.value,
                })
              }
            />
          </div>

          <div className="referrals-field">
            <label>Reward Trigger</label>
            <select
              value={settings.rewardTriggerStatus}
              onChange={(e) =>
                setSettings({ ...settings, rewardTriggerStatus: e.target.value })
              }
            >
              <option value="delivered">On Order Delivered</option>
              <option value="confirmed">On Order Confirmed</option>
            </select>
          </div>
        </div>

        <div className="referrals-settings-actions">
          <button type="submit" disabled={saving}>
            <MdSave /> {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>

      <div className="referrals-table-card">
        <div className="referrals-table-toolbar">
          <h2>Referral History ({filteredReferrals.length})</h2>
          <div className="referrals-search">
            <MdSearch />
            <input
              type="text"
              placeholder="Search referrer, referee, code, or status..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="referrals-empty">Loading referrals...</div>
        ) : filteredReferrals.length === 0 ? (
          <div className="referrals-empty">No referrals recorded yet.</div>
        ) : (
          <div className="referrals-table-wrap">
            <table className="referrals-table">
              <thead>
                <tr>
                  <th>Referrer</th>
                  <th>Referee</th>
                  <th>Code</th>
                  <th>Status</th>
                  <th>Qualifying Order</th>
                  <th>Rewards (Referrer / Referee)</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {filteredReferrals.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <strong>{r.referrer?.name || "—"}</strong>
                      <div className="ref-sub">{r.referrer?.email || ""}</div>
                    </td>
                    <td>
                      <strong>{r.referee?.name || "—"}</strong>
                      <div className="ref-sub">{r.referee?.email || ""}</div>
                    </td>
                    <td>
                      <code>{r.referralCodeUsed}</code>
                    </td>
                    <td>
                      <span className={`ref-status-pill ${r.status}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      {r.qualifyingOrder
                        ? `₹${Number(r.qualifyingOrder.totalAmount || 0).toLocaleString("en-IN")} (${r.qualifyingOrder.orderStatus})`
                        : "—"}
                    </td>
                    <td>
                      ₹{r.referrerReward || 0} / ₹{r.refereeReward || 0}
                    </td>
                    <td>
                      {r.createdAt
                        ? new Date(r.createdAt).toLocaleDateString("en-IN")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Referrals;
