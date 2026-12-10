import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { patientsApi } from "../api/services";
import { assetUrl, errorMessage } from "../api/axios";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { ErrorState, Spinner } from "../components/Loader";
import { formatMoney } from "../utils/attendance";

const LIMIT = 24;

const SMART_GROUPS = [
  { key: "all", label: "All Patients" },
  { key: "female", label: "All Female Patients" },
  { key: "male", label: "All Male Patients" },
  { key: "female_over_30", label: "Female Over 30" },
  { key: "female_under_30", label: "Female Under 30" },
  { key: "male_over_30", label: "Male Over 30" },
  { key: "male_under_30", label: "Male Under 30" },
  { key: "with_due", label: "With Pending Due" },
];

function ageFromDobString(dobStr) {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return "";
  const [y, m, d] = dobStr.split("-").map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 0 && age <= 130 ? String(age) : "";
}

export function EmpPatientFormModal({
  patient = null,
  nextPatientCode = "P1",
  alertPresets: initialPresets = [],
  onClose,
  onSaved,
}) {
  const isEdit = Boolean(patient);
  const [patientCode, setPatientCode] = useState(patient?.patientCode || nextPatientCode);
  const [firstName, setFirstName] = useState(patient?.firstName || "");
  const [middleName, setMiddleName] = useState(patient?.middleName || "");
  const [lastName, setLastName] = useState(patient?.lastName || "");
  const [gender, setGender] = useState(patient?.gender || "Female");
  const [dateOfBirth, setDateOfBirth] = useState(patient?.dateOfBirth || "");
  const [age, setAge] = useState(patient?.age != null ? String(patient.age) : "");
  const [bloodGroup, setBloodGroup] = useState(patient?.bloodGroup || "");

  const [phone, setPhone] = useState(patient?.phone || "");
  const [secondaryPhone, setSecondaryPhone] = useState(patient?.secondaryPhone || "");
  const [email, setEmail] = useState(patient?.email || "");
  const [address, setAddress] = useState(patient?.address || "");
  const [locality, setLocality] = useState(patient?.locality || "");
  const [city, setCity] = useState(patient?.city || "");
  const [zipCode, setZipCode] = useState(patient?.zipCode || "");
  const [reference, setReference] = useState(patient?.reference || "");
  const [patientType, setPatientType] = useState(patient?.patientType || "New patient");

  const [imageFile, setImageFile] = useState(null);
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [removePhoto, setRemovePhoto] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraErr, setCameraErr] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);

  const [presets, setPresets] = useState(initialPresets);
  const [alertSearch, setAlertSearch] = useState("");
  const [selectedAlerts, setSelectedAlerts] = useState(patient?.medicalAlerts || []);
  const [otherHistory, setOtherHistory] = useState(patient?.otherHistory || "");
  const [newAlertText, setNewAlertText] = useState("");
  const [showAddAlert, setShowAddAlert] = useState(false);

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (initialPresets.length > 0) return;
    let cancelled = false;
    patientsApi
      .listAlertPresets()
      .then((res) => {
        if (!cancelled) setPresets(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initialPresets.length]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setCameraErr("");
    if (!navigator.mediaDevices?.getUserMedia) return setCameraErr("Camera not supported here.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraErr("Camera access denied. Use Browse Photo instead.");
    }
  };

  const capturePhoto = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth || 640;
    canvas.height = vid.videoHeight || 480;
    canvas.getContext("2d").drawImage(vid, 0, 0, canvas.width, canvas.height);
    setPhotoDataUrl(canvas.toDataURL("image/jpeg", 0.88));
    setImageFile(null);
    setRemovePhoto(false);
    stopCamera();
  };

  const handleAddAlertPreset = async () => {
    const val = newAlertText.trim();
    if (val.length < 2) return;
    try {
      const res = await patientsApi.createAlertPreset(val);
      setPresets((prev) => [...prev, res.item].sort((a, b) => a.label.localeCompare(b.label)));
      setSelectedAlerts((prev) => [...prev, res.item.label]);
      setNewAlertText("");
      setShowAddAlert(false);
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  const previewSrc = photoDataUrl
    ? photoDataUrl
    : imageFile
      ? URL.createObjectURL(imageFile)
      : !removePhoto && patient?.photoUrl
        ? assetUrl(patient.photoUrl)
        : "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!firstName.trim()) return setErr("First name is required.");
    if (!phone.trim() || phone.trim().length < 5) return setErr("Valid phone number is required.");
    if (age === "" && !dateOfBirth) return setErr("Enter Age or Date of Birth.");

    setSaving(true);
    try {
      const payload = {
        ...(isEdit ? {} : { patientCode: patientCode.trim().toUpperCase() || undefined }),
        firstName: firstName.trim(),
        middleName: middleName.trim() || undefined,
        lastName: lastName.trim() || undefined,
        gender,
        dateOfBirth: dateOfBirth || undefined,
        age: age !== "" ? Number(age) : undefined,
        bloodGroup: bloodGroup || undefined,
        phone: phone.trim(),
        secondaryPhone: secondaryPhone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        locality: locality.trim() || undefined,
        city: city.trim() || undefined,
        zipCode: zipCode.trim() || undefined,
        reference: reference.trim() || undefined,
        patientType,
        medicalAlerts: selectedAlerts,
        otherHistory: otherHistory.trim() || undefined,
        ...(photoDataUrl && !imageFile ? { photoDataUrl } : {}),
        ...(isEdit && removePhoto ? { removePhoto: true } : {}),
      };
      const res = isEdit
        ? await patientsApi.update(patient.id, payload, imageFile || null)
        : await patientsApi.create(payload, imageFile || null);
      stopCamera();
      onSaved?.(res.patient);
      onClose();
    } catch (error) {
      setErr(errorMessage(error, "Could not save patient"));
    } finally {
      setSaving(false);
    }
  };

  const filteredPresets = presets.filter((p) =>
    !alertSearch.trim() ? true : p.label.toLowerCase().includes(alertSearch.trim().toLowerCase()),
  );

  return (
    <Modal
      open
      onClose={() => {
        stopCamera();
        onClose();
      }}
      maxWidth="max-w-4xl"
      label={isEdit ? "Edit Patient" : "Add Patient"}
    >
      <div className="max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">
              {isEdit ? `Edit Patient · ${patient.patientCode}` : "Add Patient"}
            </h3>
            <p className="text-xs text-slate-500">Demographics, contact, photo/camera &amp; medical alerts</p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {err && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{err}</div>}

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-8">
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Patient ID *</label>
                  <input
                    value={patientCode}
                    disabled={isEdit}
                    onChange={(e) => setPatientCode(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">First Name *</label>
                  <input
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Middle Name</label>
                  <input
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Last Name</label>
                  <input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Gender *</label>
                  <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Date of Birth</label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDateOfBirth(val);
                      const d = ageFromDobString(val);
                      if (d !== "") setAge(d);
                    }}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Age *</label>
                  <input type="number" min="0" max="130" value={age} onChange={(e) => setAge(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Blood Group</label>
                  <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                    <option value="">Select</option>
                    {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-", "Unknown"].map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Phone *</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Secondary Phone</label>
                  <input value={secondaryPhone} onChange={(e) => setSecondaryPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                </div>
              </div>

              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />

              <div className="grid gap-3 sm:grid-cols-3">
                <input value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Locality" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                <input value={zipCode} onChange={(e) => setZipCode(e.target.value)} placeholder="Zip code" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <select value={reference} onChange={(e) => setReference(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  <option value="">Reference (Walk-in / Referral...)</option>
                  {["Walk-in", "Doctor Referral", "Patient Referral", "Google / Search", "Instagram / Social", "Other"].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <select value={patientType} onChange={(e) => setPatientType(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  {["New patient", "Returning", "VIP", "Corporate"].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {previewSrc ? (
                  <img src={previewSrc} alt="Preview" className="h-12 w-12 rounded-xl object-cover border" />
                ) : null}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setImageFile(f);
                      setPhotoDataUrl("");
                      setRemovePhoto(false);
                    }
                  }}
                />
                <button type="button" onClick={() => fileRef.current?.click()} className="cursor-pointer rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  Browse Photo
                </button>
                <button type="button" onClick={cameraOpen ? stopCamera : openCamera} className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700">
                  <Icon name="camera" className="h-4 w-4" />
                  {cameraOpen ? "Close Camera" : "Open Camera"}
                </button>
                {previewSrc && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setPhotoDataUrl("");
                      setRemovePhoto(true);
                    }}
                    className="cursor-pointer rounded-xl px-2.5 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100"
                  >
                    Remove
                  </button>
                )}
              </div>
              {cameraErr && <p className="text-xs text-rose-600">{cameraErr}</p>}
              {cameraOpen && (
                <div className="rounded-xl bg-slate-950 p-3 text-center">
                  <video ref={videoRef} autoPlay playsInline muted className="mx-auto max-h-48 rounded-lg" />
                  <button type="button" onClick={capturePhoto} className="mt-2 cursor-pointer rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white">
                    Capture Photo
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 space-y-2 rounded-2xl border border-slate-200 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-slate-700">Medical Alerts</span>
                <button type="button" onClick={() => setShowAddAlert((s) => !s)} className="cursor-pointer rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white">
                  + Add New
                </button>
              </div>
              {showAddAlert && (
                <div className="flex gap-1.5">
                  <input value={newAlertText} onChange={(e) => setNewAlertText(e.target.value)} placeholder="New alert label..." className="flex-1 rounded-lg border px-2 py-1 text-xs" />
                  <button type="button" onClick={handleAddAlertPreset} className="cursor-pointer rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white">
                    Add
                  </button>
                </div>
              )}
              <input value={alertSearch} onChange={(e) => setAlertSearch(e.target.value)} placeholder="Search alerts..." className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                {filteredPresets.map((p) => {
                  const checked = selectedAlerts.some((x) => x.toLowerCase() === p.label.toLowerCase());
                  return (
                    <label key={p.id} className="flex cursor-pointer items-center gap-2 py-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedAlerts((prev) =>
                            checked ? prev.filter((x) => x.toLowerCase() !== p.label.toLowerCase()) : [...prev, p.label],
                          )
                        }
                      />
                      <span>{p.label}</span>
                    </label>
                  );
                })}
              </div>
              <textarea
                rows={3}
                value={otherHistory}
                onChange={(e) => setOtherHistory(e.target.value)}
                placeholder="Other History"
                className="w-full rounded-xl border border-slate-200 p-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" onClick={() => { stopCamera(); onClose(); }} className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="cursor-pointer rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
              {saving ? "Saving..." : isEdit ? "Save Changes" : "Save Patient"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export default function Patients() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [page, setPage] = useState(1);
  const [config, setConfig] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      patientsApi.config(),
      patientsApi.list({ q: search || undefined, group, page, limit: LIMIT }),
    ])
      .then(([cfg, list]) => {
        if (cancelled) return;
        setConfig(cfg);
        setData(list);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load patients"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [search, group, page, reloadKey]);

  if (loading && !data) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }
  if (error && !data) {
    return <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  }

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const groups = data?.smartGroups || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">Clinic Directory</p>
          <h1 className="text-2xl font-extrabold text-slate-900">Patients</h1>
          <p className="text-xs text-slate-500">Register patients, record clinical history &amp; collect phase-wise payments.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
        >
          <Icon name="plus" className="h-4 w-4" />
          Add Patient
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-4">
            <div>
              <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">Search</p>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name, phone, ID..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">Smart Groups</p>
              <div className="space-y-1">
                {SMART_GROUPS.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => {
                      setGroup(g.key);
                      setPage(1);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition ${
                      group === g.key ? "bg-indigo-50 text-indigo-800" : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span>{g.label}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                      {groups[g.key] ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-9 space-y-4">
          {!items.length ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No patients match your search/filter.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((p) => (
                <Link
                  key={p.id}
                  to={`/patients/${p.id}`}
                  className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
                >
                  {p.photoUrl ? (
                    <img src={assetUrl(p.photoUrl)} alt={p.fullName} className="h-14 w-14 shrink-0 rounded-xl object-cover border" />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                      <Icon name="user" className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-extrabold text-indigo-700">{p.fullName}</p>
                      {(p.stats?.pendingDue || 0) > 0 && (
                        <span className="shrink-0 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                          Due {formatMoney(p.stats.pendingDue)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{p.gender}{p.age != null ? ` · ${p.age}y` : ""}</p>
                    <p className="font-mono text-xs text-slate-500">{p.phone}</p>
                    <p className="text-[11px] font-bold text-slate-400">{p.patientCode}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
            <span>Page {page} of {totalPages} · {total} patient(s)</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((x) => x - 1)}
                className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1 font-bold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((x) => x + 1)}
                className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1 font-bold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {showAddModal && (
        <EmpPatientFormModal
          nextPatientCode={config?.nextPatientCode || "P1"}
          alertPresets={config?.alertPresets || []}
          onClose={() => setShowAddModal(false)}
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      )}
    </div>
  );
}
