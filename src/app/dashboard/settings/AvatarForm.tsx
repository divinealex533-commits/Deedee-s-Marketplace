'use client';

import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import ActionForm from '@/components/ActionForm';
import { removeAvatar, uploadAvatar } from '@/app/actions/profile';

/** Upload or remove a profile photo, with a live preview. */
export default function AvatarForm({ current, initials }: { current: string | null; initials: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shown = preview ?? current;

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="theme-fixed flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-accent to-[#8B72FF] text-3xl font-bold text-white ring-4 ring-accent/25">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="Your profile photo" className="h-full w-full object-cover" />
        ) : (
          <span aria-hidden="true">{initials}</span>
        )}
      </div>
      <div className="min-w-0 flex-[1_1_220px] space-y-3">
        <ActionForm action={uploadAvatar} compress="photo" submit="Save photo" pendingText="Uploading…" buttonClass="btn btn-primary w-full">
          {/* The real file input sits on top of the button (invisible), so a tap always opens the picker on iPhone */}
          <div className="btn btn-ghost relative w-full overflow-hidden">
            <Camera className="h-4 w-4" aria-hidden="true" /> {preview ? 'Choose another photo' : 'Choose a photo'}
            <input
              id="photo"
              name="photo"
              type="file"
              accept="image/*"
              aria-label="Choose a profile photo"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setPreview(f ? URL.createObjectURL(f) : null);
              }}
            />
          </div>
          <p className="text-[13px] text-muted">JPG, PNG or WebP. Only you and the DeeDee’s team can see it.</p>
        </ActionForm>
        {current && !preview && (
          <ActionForm action={removeAvatar} submit="Remove photo" pendingText="Removing…" buttonClass="text-sm font-medium text-muted underline-offset-4 hover:text-danger hover:underline" className="" />
        )}
      </div>
    </div>
  );
}
