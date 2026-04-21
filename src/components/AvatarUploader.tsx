import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  size?: number;       // px
  className?: string;
}

export const AvatarUploader = ({ size = 36, className }: Props) => {
  const { user, profile, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const initial = (profile?.name ?? profile?.email ?? "?").charAt(0).toUpperCase();
  const url = profile?.avatar_url ?? null;

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image");
    if (file.size > 5 * 1024 * 1024) return toast.error("Max 5 MB");

    setBusy(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
      const { error: profErr } = await supabase
        .from("profiles")
        .update({ avatar_url: pub.publicUrl })
        .eq("id", user.id);
      if (profErr) throw profErr;

      await refresh();
      toast.success("Profile picture updated");
    } catch (err: any) {
      toast.error(err.message ?? "Upload failed");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <button
      type="button"
      onClick={() => fileRef.current?.click()}
      disabled={busy}
      title="Change profile picture"
      className={`relative group rounded-full overflow-hidden bg-gradient-primary flex items-center justify-center text-sm font-semibold text-primary-foreground shrink-0 ${className ?? ""}`}
      style={{ width: size, height: size }}
    >
      {url ? (
        <img src={url} alt="Avatar" className="h-full w-full object-cover" />
      ) : (
        initial
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-background/60 opacity-0 group-hover:opacity-100 transition-opacity">
        {busy ? <Loader2 className="h-4 w-4 animate-spin text-foreground" /> : <Camera className="h-4 w-4 text-foreground" />}
      </span>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
    </button>
  );
};
