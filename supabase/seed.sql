-- 로컬 개발·테스트 전용 seed. 운영 프로젝트에 실행하지 않는다.
-- 계정: editor@example.com (발행인 겸 편집인 역할 테스트, admin)
--       reporter@example.com (편집 권한 없음: 권한 검수 T07용)
-- 비밀번호: local-dev-password-1 (로컬 전용)

do $$
declare
  v_editor uuid := '00000000-0000-4000-8000-000000000001';
  v_outsider uuid := '00000000-0000-4000-8000-000000000002';
  v_user record;
begin
  for v_user in
    select * from (values (v_editor, 'editor@example.com'), (v_outsider, 'reporter@example.com')) as t(id, email)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user.id, 'authenticated', 'authenticated', v_user.email,
      extensions.crypt('local-dev-password-1', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_user.id, v_user.id::text,
            jsonb_build_object('sub', v_user.id::text, 'email', v_user.email, 'email_verified', true),
            'email', now(), now(), now());
  end loop;

  insert into public.profiles (user_id, display_name, role) values (v_editor, '김상돈', 'admin');
  -- reporter 는 프로필이 없다 = 로그인은 되지만 편집 권한 없음
end $$;

insert into public.categories (slug, name, description, sort_order) values
  ('contests', '공모전', '캘리그라피·서예 공모전 모집과 결과 소식', 20),
  ('exhibitions', '전시·행사', '전시, 행사, 시연회 소식', 10),
  ('artists', '작가 이야기', '작가 인터뷰와 작품 세계', 30),
  ('columns', '칼럼', '전문가 칼럼과 작품 해설', 40),
  ('education', '교육·학술', '교육, 학술, 연구 소식', 50);

-- 모든 기사의 작성자는 김상돈 교수(경민대학교). 편집국 계정과 연결
insert into public.authors (slug, public_name, title, verified_bio, user_id) values
  ('kim-sangdon', '김상돈', '경민대학교 교수', '경민대학교 교수(캘리그라피기초·캘리그라피실무·캘리그라피작품제작), 디자인 석사. 한국청목캘리그라피예술협회 회장, 교수신문·한국대학신문 시사만평가, 부천타임즈 편집위원. 전 전국시사만화협회 제5·6대 회장, 방송통신심의위원회 심의위원, 경인일보 미술팀장·차장, 경기일보 편집위원.', '00000000-0000-4000-8000-000000000001');
