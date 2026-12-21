package local.ttfwidget;

enum WidgetSizeTier {
    S(420f, 0.94f, 2.85f),
    M(576f, 1.00f, 1.28f),
    TALL(1190f, 1f, 562f / 697f);

    final float logicalHeight;
    final float fontScale;
    final float exampleAspect;

    WidgetSizeTier(float logicalHeight, float fontScale, float exampleAspect) {
        this.logicalHeight = logicalHeight;
        this.fontScale = fontScale;
        this.exampleAspect = exampleAspect;
    }

    static WidgetSizeTier from(float width, float height) {
        if (width <= 0 || height <= 0) return TALL;
        if (width <= 250 || height <= 110) return S;
        return width / height <= 1.12f ? TALL : M;
    }
}
