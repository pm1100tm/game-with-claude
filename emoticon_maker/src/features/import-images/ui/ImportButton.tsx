import { ImagePlus } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Button } from '@/shared/ui';

/** 여러 이미지를 한 번에 고르는 버튼 */
export function ImportButton({ onFiles, children, disabled }: { onFiles: (files: File[]) => void; children: ReactNode; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button icon={<ImagePlus size={16} />} disabled={disabled} onClick={() => input.current!.click()}>{children}</Button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden
        onChange={(e) => { if (e.target.files?.length) onFiles([...e.target.files]); e.target.value = ''; }} />
    </>
  );
}
