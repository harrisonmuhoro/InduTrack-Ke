<?php

namespace Tests\Feature\CompanyManager;

use App\Models\Company;
use App\Models\CompanySupervisorInvitation;
use App\Notifications\SupervisorInvitationNotification;
use Carbon\CarbonImmutable;
use Tests\TestCase;

class SupervisorInvitationNotificationTest extends TestCase
{
    public function test_invitation_email_uses_configured_frontend_acceptance_url_and_expiry(): void
    {
        config(['app.frontend_url' => 'https://portal.indutrack.example']);

        $invitation = new CompanySupervisorInvitation([
            'name' => 'Amina Supervisor',
            'email' => 'amina@example.test',
            'expires_at' => CarbonImmutable::parse('2027-01-15 10:30:00'),
        ]);
        $invitation->setRelation('company', new Company(['name' => 'Example Industries']));

        $plainToken = 'single-use-secret-token';
        $mail = (new SupervisorInvitationNotification($invitation, $plainToken))
            ->toMail((object) []);

        $this->assertSame(
            "You're invited as an Industry Supervisor at Example Industries",
            $mail->subject
        );
        $this->assertSame(
            'https://portal.indutrack.example/supervisor/accept-invitation?token=' . urlencode($plainToken),
            $mail->actionUrl
        );
        $this->assertSame('Accept Invitation & Set Password', $mail->actionText);
        $this->assertStringContainsString('Amina Supervisor', implode(' ', $mail->introLines));
        $this->assertStringContainsString(
            $invitation->expires_at->toDayDateTimeString(),
            implode(' ', $mail->introLines)
        );
        $emailCopy = implode(' ', [...$mail->introLines, ...$mail->outroLines]);
        $this->assertStringNotContainsString($plainToken, $emailCopy);
    }
}
