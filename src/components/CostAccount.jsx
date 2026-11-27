import { useState } from 'react';
export default function CostAccount({ session, context = '계산·기록 저장' }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [registeringMode, setRegistering] = useState(false), [name, setName] = useState('');
  const registering = registeringMode && session.signupAvailable !== false;
  if (session.status === 'checking') return <p role="status">로그인 상태를 확인하고 있어요…</p>;
  if (session.status === 'restore-error') return <div className="cost-account cost-card"><p role="alert">{session.error}</p><button type="button" onClick={session.retry}>로그인 상태 다시 확인</button><button type="button" onClick={() => { session.logout(); session.requireLogin(); }}>다시 로그인</button></div>;
  if (session.status === 'signed-in') return <div className="cost-account cost-card cost-account-signed-in"><span>{session.user.display_name || session.user.email}님으로 로그인됨</span><button type="button" onClick={session.logout}>로그아웃</button></div>;
  return <section className="cost-account cost-card" aria-label="원가계산 로그인">
    <div><strong>{registering ? '회원가입' : `${context}을 위해 로그인해 주세요.`}</strong><p>로그인은 이 탭에서 유지되며 8시간 뒤 만료됩니다.</p></div>
    <form onSubmit={async event => { event.preventDefault(); const secret = password; setPassword('');
      if (registering) { if (await session.signup(email, secret, name)) setRegistering(false); }
      else session.login(email, secret);
    }}>
      {registering && <label>이름<input type="text" autoComplete="nickname" required maxLength={30} value={name} onChange={event => setName(event.target.value)} disabled={session.status === 'loading'} /></label>}
      <label>이메일<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={session.status === 'loading'} /></label>
      <label>비밀번호<input type="password" autoComplete={registering ? 'new-password' : 'current-password'} required minLength={registering ? 8 : undefined} value={password} onChange={event => setPassword(event.target.value)} disabled={session.status === 'loading'} /></label>
      <button type="submit" disabled={session.status === 'loading'}>{session.status === 'loading' ? '처리 중…' : registering ? '가입하기' : '로그인'}</button>
    </form>
    {session.signupAvailable !== false && <button type="button" className="auth-mode-switch" disabled={session.status === 'loading'} onClick={() => { setRegistering(value => !value); setPassword(''); }}>{registering ? '로그인으로 돌아가기' : '회원가입'}</button>}
    {session.signupAvailable === false && <p className="cost-card-note">지금은 가입을 받지 않아요. 기존 계정으로 로그인해 주세요.</p>}
    {session.notice && <p role="status">{session.notice}</p>}
    {session.error && <p role="alert" className="cost-field-error">{session.error}</p>}
  </section>;
}
