import { LegalLayout, Mail } from './LegalLayout'
import { EFFECTIVE_DATE, REVISED_DATE } from './legalInfo'

/** 개인정보 처리방침 (`/privacy`, 5단계 · 2026-11-30) */
export default function PrivacyPage() {
  return (
    <LegalLayout title="개인정보 처리방침" eyebrow="PRIVACY POLICY">
      <p>ORarchive 관리자(이하 &ldquo;관리자&rdquo;)는 서비스에 꼭 필요한 정보만 받고, 광고나 판매에 쓰지 않습니다.</p>
      <section>
        <h2>1. 처리하는 정보</h2>
        <ul>
          <li>
            <b>Google 로그인 정보:</b> 이메일, 이름, 프로필 사진 주소, Google 계정 식별 번호
          </li>
          <li>
            <b>프로필:</b> 닉네임(처음에는 Google 이름으로 만들어지고 직접 바꿀 수 있음), 화면 색 설정
          </li>
          <li>
            <b>이용자가 만든 자료:</b> 핸드아웃 · 롤꾸코드 · 로그 · 캐릭터 문서, 등록한 룰 파일(검사 · 정리한 틀과 설정만 — 원본 ZIP과 암호는 저장하지 않음)
          </li>
          <li>
            <b>자동으로 생기는 정보:</b> 로그인 상태 정보, 서버 접속 기록(IP 주소, 브라우저 정보, 접속 시각)
          </li>
        </ul>
        <p className="legal-note">로그로 불러온 원본 파일은 서버에 보내지 않고, 편집한 결과만 저장합니다.</p>
      </section>
      <section>
        <h2>2. 쓰는 목적</h2>
        <ul>
          <li>로그인과 본인 확인, 계정 관리</li>
          <li>문서 저장과 기기 간 동기화</li>
          <li>이용자가 만든 공유 링크 제공</li>
          <li>신고 처리, 부정 이용 방지, 문의 답변</li>
        </ul>
      </section>
      <section>
        <h2>3. 보관 기간과 삭제</h2>
        <ul>
          <li>계정을 삭제할 때까지 보관합니다. 계정을 삭제하면 프로필 · 문서 · 룰 파일 · 공유 링크가 서버에서 바로 지워집니다.</li>
          <li>휴지통의 문서는 이용자가 비우거나 계정을 삭제할 때까지 남습니다.</li>
          <li>서버 접속 기록은 아래 서비스 제공 업체의 정책에 따라 짧은 기간 보관된 뒤 지워집니다.</li>
          <li>법령이 보관을 요구하는 정보는 그 기간 동안 보관합니다.</li>
        </ul>
      </section>
      <section>
        <h2>4. 다른 사람에게 제공</h2>
        <p>
          개인정보를 다른 사람에게 주지 않습니다. 다만 이용자가 &ldquo;공유하기&rdquo;를 누른 캐릭터의 인적사항(이름 · 저널 · 표정 · 인적사항 칸)은 링크를 아는 누구나
          볼 수 있습니다. 공유 페이지에는 이메일 · 닉네임 같은 만든 사람의 정보가 나오지 않습니다. 법령에 따른 요청이 있을 때는 예외로 합니다.
        </p>
      </section>
      <section>
        <h2>5. 처리를 맡기는 업체와 국외 이전</h2>
        <p>서비스를 운영하려고 다음 업체의 서비스를 씁니다. 접속하거나 저장할 때 정보가 각 업체의 서버를 거칩니다.</p>
        <div className="legal-table-wrap">
          <table className="legal-table">
            <thead>
              <tr>
                <th scope="col">업체</th>
                <th scope="col">하는 일</th>
                <th scope="col">정보</th>
                <th scope="col">위치</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Supabase Inc.</td>
                <td>로그인, 데이터 저장</td>
                <td>1번의 모든 정보</td>
                <td>대한민국(서울) 데이터 센터, 업체는 미국</td>
              </tr>
              <tr>
                <td>Google LLC</td>
                <td>Google 로그인</td>
                <td>Google 로그인 정보</td>
                <td>미국 등</td>
              </tr>
              <tr>
                <td>GitHub Inc.</td>
                <td>사이트 파일 제공(GitHub Pages)</td>
                <td>접속 기록</td>
                <td>미국 등</td>
              </tr>
              <tr>
                <td>jsDelivr</td>
                <td>글꼴 파일 제공</td>
                <td>접속 기록</td>
                <td>전 세계 CDN</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="legal-note">
          문서에 다른 사이트의 이미지 주소를 넣으면, 그 문서를 보는 사람의 브라우저가 그 사이트에 접속합니다. 이때의 정보 처리는 그 사이트의 정책을 따릅니다.
        </p>
      </section>
      <section>
        <h2>6. 이 기기에 저장하는 정보</h2>
        <ul>
          <li>저장하지 않은 편집 내용과 오프라인 임시 보관분(브라우저 IndexedDB)</li>
          <li>로그인 상태, 화면 모드, 사이드바 접힘, 최근 연 항목(브라우저 localStorage)</li>
        </ul>
        <p>광고 · 분석용 쿠키나 추적 도구는 쓰지 않습니다. 브라우저의 사이트 데이터를 지우면 이 정보도 지워지며, 저장하지 않은 편집 내용도 함께 사라집니다.</p>
      </section>
      <section>
        <h2>7. 이용자의 권리</h2>
        <ul>
          <li>내 정보와 문서는 사이트에서 언제든 보고 고치고 지울 수 있습니다(설정 &gt; 계정 설정, 각 아카이브).</li>
          <li>계정 삭제로 모든 정보를 바로 지울 수 있습니다.</li>
          <li>그 밖의 열람 · 정정 · 삭제 · 처리 정지 요청은 이메일(<Mail />)로 보내 주세요. 지체 없이 처리합니다.</li>
        </ul>
      </section>
      <section>
        <h2>8. 안전하게 지키는 방법</h2>
        <ul>
          <li>데이터베이스는 본인 계정의 자료만 읽고 쓸 수 있게 막혀 있습니다.</li>
          <li>모든 통신은 HTTPS로 암호화합니다. 비밀번호는 받지 않습니다(Google 로그인만 사용).</li>
          <li>공유 페이지와 룰 파일은 화면에 그리기 전에 스크립트 · 외부 연결을 걸러 냅니다.</li>
        </ul>
      </section>
      <section>
        <h2>9. 만 14세 미만</h2>
        <p>만 14세 미만은 가입할 수 없습니다. 만 14세 미만의 정보가 수집된 것을 알게 되면 바로 지웁니다.</p>
      </section>
      <section>
        <h2>10. 개인정보 보호책임자</h2>
        <p>
          ORarchive 관리자 · <Mail />
        </p>
        <p className="legal-note">
          개인정보 침해에 관한 상담은 개인정보침해신고센터(국번 없이 118, privacy.kisa.or.kr)나 개인정보분쟁조정위원회(1833-6972, www.kopico.go.kr)에도 할 수 있습니다.
        </p>
      </section>
      <section>
        <h2>11. 방침 변경</h2>
        <p>이 방침을 바꿀 때는 시행 7일 전에(이용자에게 불리한 변경은 30일 전에) 사이트에서 알립니다.</p>
      </section>
      <section>
        <h2>부칙</h2>
        <p>이 방침은 {EFFECTIVE_DATE}부터 시행합니다.</p>
        <p>{REVISED_DATE} 개정: 캐릭터 시트 공유를 닫고, 캐릭터 인적사항 공유에 관한 내용으로 바꿨습니다.</p>
      </section>
    </LegalLayout>
  )
}
