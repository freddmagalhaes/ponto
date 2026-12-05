# PontoApp Mobile

Aplicativo Android e iOS com Expo SDK 58 e React Native. A tela atual carrega o sistema Ponto na Vercel e mantém navegação, geolocalização e compartilhamento de relatórios PDF.

## Abrir no Expo Go pelo QR code

Na pasta mobile, execute:

```powershell
npm ci
npm start
```

Com o celular e o computador na mesma rede Wi-Fi, abra o Expo Go compatível com o SDK 58. No Android, escolha **Scan QR code** dentro do Expo Go e aponte para o QR exibido no terminal. No iOS, use a câmera conforme o fluxo de abertura do Expo Go. O QR aponta para o servidor de desenvolvimento do app. A tela do Ponto acessa a Vercel pela internet.

Se a porta 8081 estiver em uso pelo TI Flow, execute `npm start -- --port 8082`. O terminal exibirá o QR para a porta escolhida. A opção **Alterar URL do servidor** da tela de recuperação permite testar outro endereço.

## Organização

- `src/app/` contém as rotas do Expo Router e o layout raiz.
- `src/features/ponto/` contém a tela, o endereço do serviço e o compartilhamento de relatórios.
- A prévia no navegador oferece um link para o sistema web. A WebView faz parte do app Android e iOS.

O app permanece na pasta mobile do repositório, com dependências e lockfile próprios. A fila offline e o desbloqueio biométrico previstos no plano terão implementação própria.

## Verificação

```powershell
npm run typecheck
npm run lint
npm run export:android
npm run export:ios
```

## Instalação e biometria

O perfil preview gera um APK Android assinado para instalar no aparelho e usar sem iniciar o Expo Go:

```powershell
npx eas-cli@27.11.0 build --platform android --profile preview
```

Abra o PontoApp e entre na conta e abra **Menu → Configurações → Segurança → Ativar biometria**. Confirme a digital ou o rosto no aviso do sistema. Depois de ativada, a proteção é solicitada ao abrir o app e ao voltar após deixá-lo em segundo plano. O código do aparelho pode ser oferecido pelo sistema no desbloqueio. A opção **Entrar com e-mail e senha** encerra a sessão local e inicia um login novo. Sair da conta desativa o vínculo biométrico do aparelho para permitir a troca de conta. A proteção guarda somente a preferência no armazenamento seguro e a autenticação acontece no aparelho.

No Android o comportamento pode ser testado também pelo Expo Go. No iPhone, Face ID requer um build próprio e a distribuição para aparelhos físicos depende do provisionamento Apple. O APK funciona sem o servidor Metro, mas o sistema de ponto ainda precisa de internet. A marcação offline continua prevista no plano.
