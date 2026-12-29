import { Music2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface ArtworkProps {
  src: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
}

export function Artwork({ src, fallbackSrc, alt, className = '', imgClassName = '' }: ArtworkProps) {
  const [currentSrc, setCurrentSrc] = useState(src);
  const [failedAll, setFailedAll] = useState(false);

  useEffect(() => {
    setCurrentSrc(src);
    setFailedAll(false);
  }, [src, fallbackSrc]);

  const handleError = () => {
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
    } else {
      setFailedAll(true);
    }
  };

  if (failedAll) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 text-white/60 ${className}`}
        aria-label={alt}
      >
        <Music2 className="h-6 w-6 opacity-70" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-slate-900/40 ${className}`}>
      <img
        src={currentSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={handleError}
        className={`h-full w-full object-cover transition-opacity duration-300 ${imgClassName}`}
      />
    </div>
  );
}
