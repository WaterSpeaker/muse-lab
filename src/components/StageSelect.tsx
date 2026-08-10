"use client";

type Props = {
  onFindDirection: () => void;
  onPolishIdea: () => void;
};

export function StageSelect({ onFindDirection, onPolishIdea }: Props) {
  return (
    <section className="content-column">
      <div className="mb-10 anim-rise">
        <h2 className="surface-heading">你现在处于哪个阶段</h2>
        <p className="type-muted mt-4 max-w-xl">
          还没方向就先答几题找选题，有方向就帮你打磨到能开工。
        </p>
      </div>

      <div className="anim-rise stack-element">
        <button
          type="button"
          className="option-chip w-full px-5 py-5 text-left"
          onClick={onFindDirection}
        >
          <span className="idea-title block text-lg">帮我找方向</span>
          <span className="type-muted mt-2 block text-sm leading-relaxed">
            拿到一批选题
          </span>
        </button>
        <button
          type="button"
          className="option-chip w-full px-5 py-5 text-left"
          onClick={onPolishIdea}
        >
          <span className="idea-title block text-lg">我有方向，帮我打磨</span>
          <span className="type-muted mt-2 block text-sm leading-relaxed">
            描述方向，几轮追问后直接出 Brief
          </span>
        </button>
      </div>
    </section>
  );
}
