# Fluxo — Gerenciador Financeiro

Aplicação web para organizar receitas e despesas, acompanhar vencimentos e visualizar uma projeção financeira para os próximos meses. Os dados são salvos automaticamente neste dispositivo.

## Requisitos

- Node.js
- npm

## Executar localmente

```sh
npm install
npm run dev
```

## Configurar login

1. Crie um projeto no [Supabase](https://supabase.com/) e habilite autenticação por e-mail e senha.
2. Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os valores de **Project URL** e **anon/public key** do projeto.
3. No Supabase, adicione `http://localhost:5173` às URLs permitidas de redirecionamento para que os links de confirmação e redefinição de senha funcionem localmente.
4. Reinicie o servidor de desenvolvimento.

O `.env.local` contém configurações locais e não deve ser enviado ao GitHub. A chave anon/public é apropriada para uso no navegador; nunca use uma chave `service_role` aqui.

O Supabase autentica os usuários. As contas financeiras continuam salvas somente no navegador e são separadas por usuário neste dispositivo; elas não são sincronizadas nem armazenadas no Supabase.

## Gerar a versão de produção

```sh
npm run build
npm run preview
```
