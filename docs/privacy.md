# Failure Monitor data handling

Failure Monitor processes reports to create and maintain issues in the Jira project selected by your administrator. Run the SDK on your server. It counts failures in memory and sends qualified reports to the installed Atlassian Forge app. Reports may include service, environment, timestamps, failure codes, operations, execution identifiers, error messages, Jira settings and an assignee account ID.

Keep passwords, customer records and personal information out of error messages and identifiers. Automatic filtering is incomplete. Anyone who can read an issue may see the evidence it contains. Review project permissions and issue visibility before connecting a service.

The app uses Forge storage for connection verifiers, service configuration, delivery state, issue associations, duplicate detection and incident counts. Connection keys should be accessible only to authorized operators. Revoking a key blocks future authentication with it. Revocation does not delete Jira issues or incident history. Issue content follows your Jira retention and access settings. Association records can remain for the life of the installation. Atlassian controls platform logs and retention after uninstall.

When an administrator enables AI summaries, selected error samples and service information are submitted to Forge LLM for drafting. Disable AI by using a connection with AI unchecked. The SDK does not require access to a developer's Atlassian credentials.

For removal or privacy requests, contact your Jira administrator and [request a private follow-up from the maintainer](https://github.com/toybz-creator/failure-monitor/issues/new). GitHub issues are public. Never include customer data, connection keys or report contents there.
