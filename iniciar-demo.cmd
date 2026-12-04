@echo off
rem sobe tudo pra apresentacao, cada coisa na sua janela: api e front do web, backend do app (spring) e o app (expo).
rem   iniciar-demo.cmd            -> normal (gera grade com a IA de verdade, precisa da ANTHROPIC_API_KEY no backend\.env)
rem   iniciar-demo.cmd ia-falsa   -> pra ensaiar sem gastar credito: a grade sai da IA falsa dos testes
rem   iniciar-demo.cmd conferir   -> so mostra o q ele achou (ip, banco, java, branch), nao sobe nada
rem precisa: node, java (o do android studio serve), backend\.env apontando pro banco (railway)
rem e o repo do mobile do lado desse (mesma pasta), ja com a ligacao com o web (docs\integracao-mobile\guia-app.md). funciona em outro pc tb
setlocal EnableDelayedExpansion
set "WEB=%~dp0"
set "MOBILE=%~dp0..\TCC-Didaskaros-MOBILE"

rem ---- o q precisa ter no pc ----
where node >nul 2>nul || ( echo Falta instalar o Node.js ^(versao LTS^): https://nodejs.org & pause & exit /b 1 )
if not exist "%MOBILE%\package.json" ( echo Nao achei o projeto do mobile em %MOBILE% & echo Os dois repos tem q ficar na mesma pasta, um do lado do outro. & pause & exit /b 1 )

rem ---- .env colado errado (linhas juntas, .env.txt): arruma sozinho ----
node "%WEB%backend\src\scripts\arruma-env.mjs"

rem ---- banco: o spring usa o mesmo do backend\.env ----
if not exist "%WEB%backend\.env" (
  copy "%WEB%backend\.env.example" "%WEB%backend\.env" >nul
  echo Criei o backend\.env. Preenche o banco ^(DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME^) e a ANTHROPIC_API_KEY, salva e roda de novo.
  notepad "%WEB%backend\.env"
  pause & exit /b 1
)
for /f "usebackq tokens=1,* delims==" %%a in ("%WEB%backend\.env") do (
  if "%%a"=="DB_HOST" set "DB_HOST=%%b"
  if "%%a"=="DB_PORT" set "DB_PORT=%%b"
  if "%%a"=="DB_USER" set "DB_USER=%%b"
  if "%%a"=="DB_PASSWORD" set "DB_PASSWORD=%%b"
  if "%%a"=="DB_NAME" set "DB_NAME=%%b"
  if "%%a"=="ANTHROPIC_API_KEY" set "CHAVE_IA=%%b"
)
set "FALTA="
for %%v in (DB_HOST DB_PORT DB_USER DB_NAME) do if not defined %%v set "FALTA=!FALTA! %%v"
if defined FALTA (
  echo O backend\.env ta incompleto, falta:!FALTA!
  echo Tem q ter uma informacao por linha. Arruma, salva e roda de novo.
  notepad "%WEB%backend\.env"
  pause & exit /b 1
)
set "SPRING_DATASOURCE_URL=jdbc:mysql://%DB_HOST%:%DB_PORT%/%DB_NAME%?allowPublicKeyRetrieval=true&useSSL=false"
set "SPRING_DATASOURCE_USERNAME=%DB_USER%"
set "SPRING_DATASOURCE_PASSWORD=%DB_PASSWORD%"

rem ---- ip do note na rede de agora (na escola muda), o celular chega nele por esse ip ----
rem pega a interface por onde a internet sai de verdade (menor metrica), assim vpn tipo radmin fica de fora
set "IP="
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "$r = Get-NetRoute -DestinationPrefix 0.0.0.0/0 | Sort-Object { $_.RouteMetric + (Get-NetIPInterface -InterfaceIndex $_.InterfaceIndex -AddressFamily IPv4).InterfaceMetric } | Select-Object -First 1; (Get-NetIPAddress -InterfaceIndex $r.InterfaceIndex -AddressFamily IPv4 | Select-Object -First 1).IPAddress"`) do set "IP=%%i"
if not defined IP ( echo Nao achei o IP da rede. O note ta conectado no Wi-Fi? & pause & exit /b 1 )

rem ---- java: o do android studio serve, ou qualquer java 21+ instalado ----
if not defined JAVA_HOME if exist "C:\Program Files\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
set "JAVA_OK="
if defined JAVA_HOME set "JAVA_OK=1"
where java >nul 2>nul && set "JAVA_OK=1"

rem ---- branch do mobile ----
set "BRANCH="
for /f "usebackq delims=" %%b in (`git -C "%MOBILE%" branch --show-current 2^>nul`) do set "BRANCH=%%b"

echo.
echo  IP do note ........ %IP%
echo  Banco ............. %DB_HOST%:%DB_PORT%/%DB_NAME%
if defined JAVA_HOME ( echo  Java .............. %JAVA_HOME% ) else ( echo  Java .............. o do PATH )
echo  Mobile ............ %MOBILE% (branch %BRANCH%)
if defined CHAVE_IA ( echo  Chave da IA ....... preenchida ) else ( echo  Chave da IA ....... VAZIA: gerar grade nao vai funcionar, use "iniciar-demo.cmd ia-falsa" pra ensaiar )
echo.
if "%DB_HOST%"=="127.0.0.1" echo  AVISO: o .env aponta pro banco local ^(XAMPP^). Pra apresentacao tem q ser o do Railway, ve se colou e salvou o .env certo.
if not defined JAVA_OK echo  AVISO: nao achei o Java, o backend do app nao vai subir. Instala o Android Studio ou o Java 21 em adoptium.net
if not exist "%MOBILE%\src\services\didaskaros.ts" echo  AVISO: o app ainda nao tem a ligacao com o web ^(grade e disponibilidade^). Ver docs\integracao-mobile\guia-app.md
if /i "%~1"=="conferir" exit /b 0

rem ---- primeira vez no pc: instala as dependencias (demora uns minutos so dessa vez) ----
for %%d in ("%WEB%backend" "%WEB%frontend\didaskaros" "%MOBILE%") do (
  if not exist "%%~d\node_modules" (
    echo  Instalando dependencias em %%~d ...
    pushd "%%~d" & call npm install --no-audit --no-fund & popd
  )
)

rem ---- app: aponta pro ip de agora (.env.local e ignorado pelo git do mobile) ----
(
  echo # gerado pelo iniciar-demo.cmd do web, so vale nessa maquina
  echo EXPO_PUBLIC_API_URL_VINICIUS=http://%IP%:8080
  echo EXPO_PUBLIC_API_URL_WEB=http://%IP%:3333
) > "%MOBILE%\.env.local"
set "REACT_NATIVE_PACKAGER_HOSTNAME=%IP%"

if /i "%~1"=="ia-falsa" (
  echo  Modo ensaio: a grade vai sair da IA falsa dos testes, sem gastar credito.
  set "ANTHROPIC_API_KEY=chave-falsa-teste"
  set "ANTHROPIC_BASE_URL=http://localhost:4600"
  start "IA falsa (ensaio)" /d "%WEB%frontend\didaskaros" cmd /k npx tsx tests/integracao/ia-falsa.ts
)

start "Web - API (3333)" /d "%WEB%backend" cmd /k npm run dev
start "Web - front (5174)" /d "%WEB%frontend\didaskaros" cmd /k npm run dev -- --port 5174
start "App - backend Spring (8080)" /d "%MOBILE%\backend" cmd /k .\mvnw.cmd spring-boot:run
start "App - Expo (QR code)" /d "%MOBILE%" cmd /k npx expo start --lan --go

echo  Subindo... daqui a pouco abre o web no navegador.
echo  No celular: Expo Go, mesmo Wi-Fi do note, le o QR code da janela "App - Expo".
ping -n 13 127.0.0.1 >nul
start "" http://localhost:5174
endlocal
