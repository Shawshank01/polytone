# Set up a Vertex AI API key for Polytone

- **Personal Gmail, including projects listed under No organization** — Start with [Express mode](#personal-gmail-express-mode). Google provisions the API and generates a key during signup.
- **A project in a Google Cloud organization** — Use the [service-account setup](#organization-project-service-account-bound-key) if you need a dedicated service account and a key restricted to the Vertex AI service.

Polytone's **Vertex AI / Cloud Agent Platform (Gemini)** provider sends the key in the `x-goog-api-key` header to `https://aiplatform.googleapis.com/v1/publishers/google/models/MODEL_ID:generateContent`. This is the Express-format endpoint. It omits the project ID and location. [Polytone source](polytone.user.js) · [Express REST API](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/express-mode/api-reference)

## Personal Gmail Express mode

1. Sign in with your personal Gmail account and start the setup in the [Google Cloud Express mode console](https://console.cloud.google.com/expressmode). Google handles API enablement during signup.
2. If you're eligible as a new Google Cloud user, Express mode offers a 90-day free tier within its quotas and requires no billing information. If you already have a Cloud Billing account, follow the Express setup prompts to link it for paid usage. Enabling billing and leaving Express mode are separate actions. [Express mode billing and eligibility](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview)
3. Open [Agent Studio → API Keys](https://console.cloud.google.com/agent-platform/studio/settings/api-keys) and copy the key generated during signup. You can also find it under **APIs & Services → Credentials** in the Express console. The generated key is ready to test. If you require Vertex-only access and the console exposes API restrictions for that key, check its current restrictions and select only the entry for `aiplatform.googleapis.com`. Confirm the saved restriction and retest. [Find your Express API key](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys#create_an_express_mode_api_key) · [API key restrictions](https://docs.cloud.google.com/docs/authentication/api-keys#api-restrictions)
4. In Polytone settings, set **API Provider** to **Vertex AI / Cloud Agent Platform (Gemini)**. Click **Enter API key** or **Change API key** and paste the key. In **Gemini Model**, enter a currently supported Express text model, such as `gemini-2.5-flash` if it appears in Google's current list. Click **Test API**. When you see `✓ API works`, click **Save Settings**. [Express models and rate limits](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview#available_models_and_rate_limits_in_express_mode)

**Before selecting Activate now on the Agent Studio overview**, check whether the action ends Express mode. Google directs upgraded users to use a standard endpoint with a project ID and location. Polytone's Vertex provider has a fixed Express-format URL and provides no project or location fields. Keep Express mode active if you rely on the Express key with this provider. [Upgrade from Express mode](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview#start_using_all_google_cloud_capabilities)

## Organization project service-account-bound key

Google's default policy allows service-account API key bindings for `generativelanguage.googleapis.com`. For `aiplatform.googleapis.com`, the project needs an effective policy that permits binding. Changing the policy requires a Google Cloud organization resource, so a project under **No organization** cannot use this setup. [Authorization key requirements](https://docs.cloud.google.com/docs/authentication/api-keys#enable-authorization-keys)

### 1. Create the project, link billing, and enable the API

1. In the Google Cloud console, open the project picker and select **New Project**. Enter a name, select your organization or a folder in that organization as the parent, and choose an active Cloud Billing account if prompted. Click **Create**, then select the new project. For an existing project without billing, go to **Billing → Manage billing accounts → My projects**. Open the project's actions menu, choose **Change billing**, select the account, and click **Set account**. [Create a project](https://docs.cloud.google.com/resource-manager/docs/creating-managing-projects) · [Link a billing account](https://docs.cloud.google.com/billing/docs/how-to/modify-project)
2. Open **APIs & Services → Library** and enable **Agent Platform API**, which may appear as **Vertex AI API**. Check that the service name is `aiplatform.googleapis.com`. Project-level IAM grants stay with the project where they were assigned. A new project can inherit IAM and organization policies from its parent. [Agent Platform setup](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys?usertype=standard) · [Organization policy inheritance](https://docs.cloud.google.com/organization-policy/apply-policies)

### 2. Allow Vertex AI key binding and confirm creator permissions

1. Under **IAM & Admin → Organization Policies**, select the target project and open **Block service account API key bindings** (`constraints/iam.managed.disableServiceAccountApiKeyCreation`).
2. If the effective policy blocks Vertex AI bindings, ask an **Organization Policy Administrator** (`roles/orgpolicy.policyAdmin`) to open **Manage policy → Override parent's policy → Add a rule**. Set **Enforcement** to **On**, choose **Edit → Value type → User-defined**, and add `aiplatform.googleapis.com` to the allowlist. Include any other entries your administrator needs to preserve. Click **Done → Set policy**. [Configure the organization policy](https://docs.cloud.google.com/docs/authentication/api-keys#enable-authorization-keys)

For the person creating the bound key, Google lists these predefined roles. Equivalent permissions can come from existing grants or custom roles. Creating the service account and granting its project role also require the corresponding IAM permissions. [Required roles for API keys](https://docs.cloud.google.com/docs/authentication/api-keys#required-roles)

- API Keys Admin (`roles/serviceusage.apiKeysAdmin`)
- Service Usage Viewer (`roles/serviceusage.serviceUsageViewer`)
- Service Account User (`roles/iam.serviceAccountUser`)
- Service Account API Key Binding Admin (`roles/iam.serviceAccountApiKeyBindingAdmin`)

### 3. Create the dedicated service account

Under **IAM & Admin → Service Accounts**, click **Create service account**. Enter a name and ID such as `vertex-key-runner`. Click **Create and continue**, grant **Agent Platform Express User** (`roles/aiplatform.expressUser`), and finish the wizard. This is the role Google's bound-key guide specifies, and it includes `aiplatform.endpoints.predict`. The broader **Agent Platform User** role (`roles/aiplatform.user`) also includes that permission. On the project's **IAM** page, verify the grant for `vertex-key-runner@PROJECT_ID.iam.gserviceaccount.com`. [Google's bound-key setup](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys?usertype=standard) · [Agent Platform roles and permissions](https://docs.cloud.google.com/iam/docs/roles-permissions/aiplatform)

### 4. Create and restrict the bound key

1. Open **APIs & Services → Credentials → Create credentials → API key**.
2. Select **Authenticate API calls through a service account** and choose `vertex-key-runner`.
3. Under **API restrictions**, select **Restrict key** and add only `aiplatform.googleapis.com`. The console requires at least one API restriction, and the selected service must match the effective policy allowlist when enforcement is on. This restricts the key to the API service, which can expose global and regional endpoints. **Gemini API / Generative Language API** (`generativelanguage.googleapis.com`) stays outside the allowlist.
4. Click **Create**. Verify the bound account email and the single allowed service in the key details. Copy the key for Polytone and keep it private. [Create and restrict API keys](https://docs.cloud.google.com/docs/authentication/api-keys) · [Agent Platform endpoints](https://docs.cloud.google.com/gemini-enterprise-agent-platform/machine-learning/general/googleapi-access-methods)

### 5. Test the connection, restriction, and billing

1. In Polytone, select **Vertex AI / Cloud Agent Platform (Gemini)**, enter the key, and choose a Gemini model available through the Express-format endpoint. Click **Test API**, then **Save Settings** after you see `✓ API works`. Google documents standard project-scoped endpoints separately, so test the bound key against the exact endpoint Polytone uses. If you just granted the role, IAM changes typically take about two minutes to propagate and can take seven minutes or longer. [Express REST API](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/express-mode/api-reference) · [IAM propagation](https://docs.cloud.google.com/iam/docs/access-change-propagation)
2. To test the API restriction, temporarily select **Google Gemini API (Native)**, enter the same key, click **Test API**, and then click **Cancel**. This provider calls `generativelanguage.googleapis.com`, which should reject the restricted key. If the result only shows `403`, confirm the allowlist in the key details because permissions and API enablement can also cause that status. [API key restrictions](https://docs.cloud.google.com/docs/authentication/api-keys#api-restrictions)
3. In the linked billing account, open **Billing → Credits** and check eligible services or SKUs, remaining balance, and expiration. Once the test usage appears, filter **Billing → Reports** by project and service to see the promotional credits applied. Full coverage depends on eligibility and the available balance. [View credit details](https://docs.cloud.google.com/billing/docs/how-to/resolve-issues) · [View credits in billing reports](https://docs.cloud.google.com/billing/docs/how-to/reports/savings-and-credits)
