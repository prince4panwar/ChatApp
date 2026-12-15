"use client";

import { useRef, useState, type ChangeEvent } from "react";

import Avatar from "@/components/Avatar";
import Modal from "@/components/Modal";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import type { PublicUser } from "@/lib/types";

interface ProfileDialogProps {
  open: boolean;
  me: PublicUser;
  onClose: () => void;
  onUpdated: (user: PublicUser) => void;
}

export default function ProfileDialog({
  open,
  me,
  onClose,
  onUpdated,
}: ProfileDialogProps) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio ?? "");
  const [avatar, setAvatar] = useState(me.avatar ?? "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);

    try {
      const { attachments } = await api.upload([file]);

      if (attachments[0]) setAvatar(attachments[0].url);
    } catch (uploadError) {
      toast(
        uploadError instanceof Error ? uploadError.message : "Upload failed",
        "error"
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleSave() {
    setError("");

    if (name.trim().length < 2) {
      setError("Your name needs at least 2 characters.");
      return;
    }

    setSaving(true);

    try {
      const { user } = await api.updateProfile({
        name: name.trim(),
        bio: bio.trim(),
        avatar,
      });

      onUpdated(user);
      toast("Profile updated", "success");
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Couldn't save profile"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Your profile"
      description="This is how you appear in conversations."
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-3.5 py-2 text-[13px] font-medium text-ink-soft transition hover:bg-surface-muted"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || uploading}
            className="rounded-lg bg-accent px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <Avatar user={{ ...me, avatar }} size={64} online showPresence />

          <div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] font-medium text-ink-soft transition hover:bg-surface-muted disabled:opacity-60"
            >
              <Icon name="camera" size={13} />
              {uploading ? "Uploading…" : "Change photo"}
            </button>

            {avatar ? (
              <button
                type="button"
                onClick={() => setAvatar("")}
                className="ml-2 text-[12px] font-medium text-ink-muted transition hover:text-danger"
              >
                Remove
              </button>
            ) : null}

            <p className="mt-1.5 text-[11px] text-ink-muted">
              PNG, JPG or GIF up to 10 MB
            </p>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleAvatar}
            className="hidden"
            aria-label="Upload profile photo"
          />
        </div>

        <div>
          <label
            htmlFor="profile-name"
            className="mb-1.5 block text-[12px] font-medium text-ink-soft"
          >
            Name
          </label>

          <input
            id="profile-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={50}
            className="w-full rounded-xl border border-line bg-surface-muted px-3 py-2 text-[13px] text-ink outline-none transition focus:border-accent focus:bg-surface"
          />
        </div>

        <div>
          <label
            htmlFor="profile-bio"
            className="mb-1.5 block text-[12px] font-medium text-ink-soft"
          >
            Status
          </label>

          <textarea
            id="profile-bio"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            maxLength={160}
            rows={3}
            placeholder="Available"
            className="w-full resize-none rounded-xl border border-line bg-surface-muted px-3 py-2 text-[13px] text-ink outline-none transition placeholder:text-ink-muted focus:border-accent focus:bg-surface"
          />

          <p className="mt-1 text-right text-[10.5px] text-ink-muted">
            {bio.length}/160
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-muted px-3 py-2.5">
          <p className="text-[11px] font-medium text-ink-muted">Email</p>
          <p className="mt-0.5 truncate text-[12.5px] text-ink">{me.email}</p>
        </div>

        {error ? (
          <p
            className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
