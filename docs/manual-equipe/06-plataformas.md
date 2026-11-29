# 06 — Web, Android e iOS
[Voltar ao índice](README.md)

## Uma experiência compartilhada

A interface principal vem de public/html/index.html e recursos estáticos. Android e iOS envolvem essa interface em uma WebView, em vez de reimplementar todas as atividades nativamente. O documento de paridade V112.22 descreve a experiência Web compartilhada com identificação do canal físico preservada. Isso facilita manutenção e reaproveitamento do back-end D1/Worker.

| Canal | Arquivos-chave |
|---|---|
| Web/PWA | [HTML](../../public/html/index.html), [SW](../../public/static/sw.js), [instalador](../../public/instalar.html), [canais](../../public/static/release-channels.json) |
| Android | [MainActivity.java](../../android-app/app/src/main/java/com/educamaisdigital/educa/MainActivity.java), [projeto Android](../../android-app/) e [android-bridge.js](../../public/static/js/android-bridge.js) |
| iOS | [EducaDigitalApp.swift](../../ios-app/EducaDigital/EducaDigitalApp.swift), [CloudflareTrainingWebView.swift](../../ios-app/EducaDigital/CloudflareTrainingWebView.swift), [project.yml](../../ios-app/project.yml) |
| Proteção opcional iOS | [CallDirectoryProvider.swift](../../ios-app/CallerIDExtension/CallDirectoryProvider.swift), [SpamNumberStore.swift](../../ios-app/Shared/SpamNumberStore.swift) |

O manifesto versionado declara shared 112.22, interface 112.84 para os três canais e native 112.31 para Android/iOS. O commit de restauração se identifica como V112.89. Esses rótulos têm finalidades distintas; não garantem a versão publicada nem instalada.

## Atualizações

Mudanças compartilhadas de HTML/CSS/JS ou API podem aparecer nos shells que carregam o site atualizado, sujeitas a cache e conectividade. Mudanças Java/Swift, permissões, manifestos ou SDK exigem novo build assinado e distribuição. Uma publicação Web não equivale a publicar APK ou TestFlight.

## Limites e teste

Câmera, microfone e seleção de imagens dependem de autorização do usuário e regras da plataforma. Extensão de identificação de chamadas no iOS é opcional, sujeita às limitações do sistema; não é uma central que monitora todas as chamadas. A simulação não lê contas reais, mensagens ou transações. Testar Android real, iPhone real (Safari e WKWebView), desktop e PWA: login, menu, navegação, áudio, teclado, rolagem, áreas seguras, orientação, cache e acessibilidade.

Referências: [sincronização V112.22](../plataformas/SINCRONIZACAO_WEB_ANDROID_IOS_V11222.md), [instalação mobile](../INSTALAR_ANDROID_IPHONE_V11158.md), [README iOS](../../ios-app/README.md), [TestFlight](../../ios-app/TESTFLIGHT_AUTOUPDATE.md).
