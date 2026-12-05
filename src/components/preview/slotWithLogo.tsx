import { HeaderFooterLogoConfig, LogoSlot } from '../../types/template';
import { MM_TO_PX } from './previewHelpers';

export function renderSlotWithLogo(
  slot: LogoSlot,
  text: string,
  logo: HeaderFooterLogoConfig,
  logoEnabled: boolean,
  alignClass: string
) {
  const hasLogoHere = logoEnabled && logo.slot === slot;
  const logoNode = hasLogoHere ? (
    logo.dataUrl ? (
      <img
        src={logo.dataUrl}
        alt={logo.fileName ?? 'Logo'}
        style={{
          height: `${logo.heightMm * MM_TO_PX}px`,
          transform: `translateY(${-logo.verticalOffsetMm * MM_TO_PX}px)`,
          opacity: logo.opacity,
        }}
        className="object-contain shrink-0"
      />
    ) : (
      <span
        style={{
          height: `${Math.min(logo.heightMm, 12) * MM_TO_PX}px`,
          transform: `translateY(${-logo.verticalOffsetMm * MM_TO_PX}px)`,
          opacity: logo.opacity,
        }}
        className="px-1.5 inline-flex items-center justify-center text-[9px] font-mono border border-current/40 rounded-xs opacity-70 shrink-0"
      >
        LOGO
      </span>
    )
  ) : null;

  const textNode =
    text && (!hasLogoHere || logo.placement !== 'replaceSlot') ? (
      <span className="whitespace-pre-line leading-tight">{text}</span>
    ) : null;

  const justify =
    alignClass === 'text-right'
      ? 'justify-end'
      : alignClass === 'text-center'
        ? 'justify-center'
        : 'justify-start';

  return (
    <span
      style={{ gap: `${logo.gapMm * MM_TO_PX}px` }}
      className={`flex items-center ${justify} ${alignClass} min-w-0`}
    >
      {hasLogoHere && logo.placement === 'afterText' ? (
        <>
          {textNode}
          {logoNode}
        </>
      ) : (
        <>
          {logoNode}
          {textNode}
        </>
      )}
    </span>
  );
}
